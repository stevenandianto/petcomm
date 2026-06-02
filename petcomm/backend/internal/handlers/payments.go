package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type PaymentHandler struct {
	DB        *gorm.DB
	ServerKey string // Midtrans server key, used to verify signature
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

// Webhook implements FR-4.1: receives async payment notifications and moves the
// order to "paid" so Admin can process it. In production, verify SignatureKey =
// sha512(order_id + status_code + gross_amount + ServerKey) before trusting it.
func (h *PaymentHandler) Webhook(c *gin.Context) {
	var notif midtransNotification
	if err := c.ShouldBindJSON(&notif); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid payload"})
		return
	}

	// TODO(production): verify notif.SignatureKey here and reject on mismatch.

	orderID, err := uuid.Parse(notif.OrderID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid order id"})
		return
	}

	var newStatus models.OrderStatus
	switch notif.TransactionStatus {
	case "settlement", "capture":
		newStatus = models.StatusPaid
	case "pending":
		newStatus = models.StatusWaitingForPayment
	default:
		// deny / expire / cancel — leave the order, optionally restock here.
		c.JSON(http.StatusOK, gin.H{"ignored": notif.TransactionStatus})
		return
	}

	if err := h.DB.Model(&models.Order{}).
		Where("id = ? AND status = ?", orderID, models.StatusWaitingForPayment).
		Update("status", newStatus).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update order"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true})
}
