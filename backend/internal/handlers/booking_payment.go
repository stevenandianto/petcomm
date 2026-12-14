package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

// bookingOrderPrefix marks a Midtrans order id as a booking payment rather than a
// shop order, so one webhook can serve both.
const bookingOrderPrefix = "BK-"

// bookingGatewayID is the Midtrans order id for one payment attempt on a booking.
func bookingGatewayID(id uuid.UUID, attempt int) string {
	return fmt.Sprintf("%s%s-%d", bookingOrderPrefix, id, attempt)
}

// parseBookingGatewayID reverses bookingGatewayID. A UUID holds dashes itself, so
// the attempt is whatever follows the last one.
func parseBookingGatewayID(s string) (uuid.UUID, int, bool) {
	rest, ok := strings.CutPrefix(s, bookingOrderPrefix)
	i := strings.LastIndex(rest, "-")
	if !ok || i < 0 {
		return uuid.Nil, 0, false
	}
	id, err := uuid.Parse(rest[:i])
	if err != nil {
		return uuid.Nil, 0, false
	}
	attempt, err := strconv.Atoi(rest[i+1:])
	if err != nil || attempt < 0 {
		return uuid.Nil, 0, false
	}
	return id, attempt, true
}

// Pay creates (or returns) the Midtrans payment page for a booking. Paying online is
// optional: an unpaid booking stays confirmed and can still be paid at the shop.
func (h *BookingHandler) Pay(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	if h.Payments == nil || !h.Payments.Configured() {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Pembayaran belum diatur di server ini."})
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID booking tidak valid."})
		return
	}

	var booking models.Booking
	if err := h.DB.Preload("Service").First(&booking, "id = ? AND user_id = ?", id, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Booking tidak ditemukan."})
		return
	}
	switch {
	case booking.PaidAt != nil:
		c.JSON(http.StatusConflict, gin.H{"error": "Booking ini sudah dibayar."})
		return
	case booking.Status != models.BookingConfirmed || !booking.StartsAt.After(h.now()):
		c.JSON(http.StatusConflict, gin.H{"error": "Booking ini udah nggak bisa dibayar online."})
		return
	}

	if booking.PaymentRedirectURL != "" {
		c.JSON(http.StatusOK, gin.H{"redirectUrl": booking.PaymentRedirectURL, "token": booking.PaymentToken, "reused": true})
		return
	}

	name := "Layanan"
	if booking.Service != nil {
		name = booking.Service.Name
	}
	var user models.User
	_ = h.DB.Select("name", "email", "phone").First(&user, "id = ?", userID).Error

	session, err := h.Payments.CreateSession(c.Request.Context(), services.PaymentRequest{
		OrderID:       bookingGatewayID(booking.ID, booking.PaymentAttempt),
		GrossAmount:   booking.Price,
		Items:         []services.PaymentItem{{ID: booking.ServiceID.String(), Name: truncate(name, 50), Price: booking.Price, Quantity: 1}},
		CustomerName:  user.Name,
		CustomerEmail: user.Email,
		CustomerPhone: user.Phone,
		FinishURL:     h.FinishURL,
	})
	if err != nil {
		if errors.Is(err, services.ErrPaymentRejected) {
			c.JSON(http.StatusBadGateway, gin.H{"error": "Payment gateway menolak booking ini."})
			return
		}
		c.JSON(http.StatusBadGateway, gin.H{"error": "Payment gateway tidak bisa dihubungi."})
		return
	}

	// Only store it against the attempt it was made for, so a webhook that bumped the
	// attempt in the meantime isn't overwritten with a dead session.
	h.DB.Model(&models.Booking{}).
		Where("id = ? AND payment_attempt = ? AND paid_at IS NULL", booking.ID, booking.PaymentAttempt).
		Updates(map[string]any{"payment_token": session.Token, "payment_redirect_url": session.RedirectURL})

	c.JSON(http.StatusCreated, gin.H{"redirectUrl": session.RedirectURL, "token": session.Token})
}

// bookingNotification handles a verified Midtrans notification for a booking.
func (h *PaymentHandler) bookingNotification(c *gin.Context, notif midtransNotification) {
	id, attempt, ok := parseBookingGatewayID(notif.OrderID)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid order id"})
		return
	}
	var booking models.Booking
	if err := h.DB.First(&booking, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "booking not found"})
		return
	}

	switch notif.TransactionStatus {
	case "settlement", "capture":
		if notif.FraudStatus == "challenge" {
			c.JSON(http.StatusOK, gin.H{"ignored": "fraud_status=challenge"})
			return
		}
		paid, err := parseGrossAmount(notif.GrossAmount)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid gross_amount"})
			return
		}
		if paid != booking.Price {
			c.JSON(http.StatusConflict, gin.H{"error": "amount mismatch", "expected": booking.Price, "received": paid})
			return
		}
		// Money arrived, so record it even if the booking was cancelled meanwhile:
		// the shop then knows to refund. The predicate makes retries harmless.
		if err := h.DB.Model(&models.Booking{}).
			Where("id = ? AND paid_at IS NULL", id).
			Update("paid_at", time.Now()).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update booking"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"ok": true, "paid": true})

	case "deny", "expire", "cancel", "failure":
		// The booking keeps its slot; only this payment page is dead. Move to a new
		// attempt so the customer can pay again (or pay at the shop). Only the
		// current attempt counts, so a stale notification changes nothing.
		if err := h.DB.Model(&models.Booking{}).
			Where("id = ? AND payment_attempt = ? AND paid_at IS NULL", id, attempt).
			Updates(map[string]any{
				"payment_token":        "",
				"payment_redirect_url": "",
				"payment_attempt":      attempt + 1,
			}).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update booking"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"ok": true, "reason": notif.TransactionStatus})

	default:
		c.JSON(http.StatusOK, gin.H{"ignored": notif.TransactionStatus})
	}
}
