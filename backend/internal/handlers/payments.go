package handlers

import (
	"crypto/sha512"
	"crypto/subtle"
	"encoding/hex"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type PaymentHandler struct {
	DB        *gorm.DB
	ServerKey string // Midtrans server key, used to verify the notification signature
}

// midtransNotification is a subset of the Midtrans HTTP notification payload.
type midtransNotification struct {
	OrderID           string `json:"order_id"`
	TransactionStatus string `json:"transaction_status"` // settlement, capture, pending, deny, expire, cancel
	FraudStatus       string `json:"fraud_status"`
	SignatureKey      string `json:"signature_key"`
	StatusCode        string `json:"status_code"`
	GrossAmount       string `json:"gross_amount"`
}

// signature is the value Midtrans is expected to have sent:
// sha512(order_id + status_code + gross_amount + server_key), hex-encoded.
func (n midtransNotification) signature(serverKey string) string {
	sum := sha512.Sum512([]byte(n.OrderID + n.StatusCode + n.GrossAmount + serverKey))
	return hex.EncodeToString(sum[:])
}

// Webhook implements FR-4.1: receives async payment notifications and advances the
// order status.
//
// This endpoint is unauthenticated by necessity — the gateway calls it, not a user —
// so the signature check below is the *only* thing standing between a stranger and
// the ability to mark any order paid. Treat it accordingly: verify before trusting
// any field, and confirm the amount matches what we actually charged.
func (h *PaymentHandler) Webhook(c *gin.Context) {
	var notif midtransNotification
	if err := c.ShouldBindJSON(&notif); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid payload"})
		return
	}

	// Without a server key we cannot verify anything, and an unverifiable webhook is
	// indistinguishable from a forged one. Refuse rather than fall open.
	if h.ServerKey == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "payment verification not configured: set MIDTRANS_SERVER_KEY",
		})
		return
	}

	expected := notif.signature(h.ServerKey)
	got := strings.ToLower(strings.TrimSpace(notif.SignatureKey))
	if subtle.ConstantTimeCompare([]byte(got), []byte(expected)) != 1 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid signature"})
		return
	}

	if strings.HasPrefix(notif.OrderID, bookingOrderPrefix) {
		h.bookingNotification(c, notif)
		return
	}

	orderID, err := uuid.Parse(notif.OrderID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid order id"})
		return
	}

	switch notif.TransactionStatus {
	case "settlement", "capture":
		// Midtrans reports card captures that are still under fraud review; those are
		// not money in the bank yet.
		if notif.FraudStatus == "challenge" {
			c.JSON(http.StatusOK, gin.H{"ignored": "fraud_status=challenge"})
			return
		}
		h.markPaid(c, orderID, notif.GrossAmount)

	case "pending":
		// Nothing to do — the order already sits in waiting_for_payment.
		c.JSON(http.StatusOK, gin.H{"ok": true, "status": models.StatusWaitingForPayment})

	case "deny", "expire", "cancel", "failure":
		h.cancelAndRestock(c, orderID, notif.TransactionStatus)

	default:
		c.JSON(http.StatusOK, gin.H{"ignored": notif.TransactionStatus})
	}
}

// markPaid moves waiting_for_payment → paid, but only if the amount settled matches
// the order total. A signature proves the message came from the gateway; it does not
// prove it is about the amount we expected.
func (h *PaymentHandler) markPaid(c *gin.Context, orderID uuid.UUID, grossAmount string) {
	var order models.Order
	if err := h.DB.First(&order, "id = ?", orderID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "order not found"})
		return
	}

	paid, err := parseGrossAmount(grossAmount)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid gross_amount"})
		return
	}
	if paid != order.TotalAmount {
		c.JSON(http.StatusConflict, gin.H{
			"error":    "amount mismatch",
			"expected": order.TotalAmount,
			"received": paid,
		})
		return
	}

	// The status predicate makes this idempotent: gateways retry notifications, and a
	// replay must not move an already-shipped order back to paid.
	now := time.Now()
	res := h.DB.Model(&models.Order{}).
		Where("id = ? AND status = ?", orderID, models.StatusWaitingForPayment).
		Updates(map[string]any{"status": models.StatusPaid, "paid_at": now})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update order"})
		return
	}
	if res.RowsAffected == 0 {
		// Already past waiting_for_payment. Acknowledge so the gateway stops retrying.
		c.JSON(http.StatusOK, gin.H{"ok": true, "note": "already processed", "status": order.Status})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true, "status": models.StatusPaid})
}

// cancelAndRestock returns reserved stock to inventory when a payment will never
// arrive. Checkout decrements stock up front to prevent oversell (PRD §4A); without
// this the decrement is permanent and every expired order silently burns inventory.
func (h *PaymentHandler) cancelAndRestock(c *gin.Context, orderID uuid.UUID, reason string) {
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var order models.Order
		if err := tx.Preload("Items").
			Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&order, "id = ?", orderID).Error; err != nil {
			return err
		}
		// Only a reservation that is still outstanding can be released. Anything
		// already paid/shipped/cancelled is left untouched, which also makes the
		// gateway's retries harmless.
		if order.Status != models.StatusWaitingForPayment {
			return nil
		}
		for _, item := range order.Items {
			if err := tx.Model(&models.Product{}).
				Where("id = ?", item.ProductID).
				UpdateColumn("stock", gorm.Expr("stock + ?", item.Quantity)).Error; err != nil {
				return err
			}
		}
		return tx.Model(&order).Updates(map[string]any{
			"status":       models.StatusCancelled,
			"cancelled_at": time.Now(),
		}).Error
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not cancel order"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true, "status": models.StatusCancelled, "reason": reason})
}

// parseGrossAmount converts Midtrans's decimal string ("320000.00") to the integer
// rupiah the order was priced in.
func parseGrossAmount(s string) (int64, error) {
	f, err := strconv.ParseFloat(strings.TrimSpace(s), 64)
	if err != nil {
		return 0, err
	}
	return int64(math.Round(f)), nil
}
