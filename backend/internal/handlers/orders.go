package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

type OrderHandler struct {
	DB       *gorm.DB
	Shipping *services.ShippingService
	// Payments may be nil when no gateway key is configured; Pay answers 503 rather
	// than the whole service refusing to start.
	Payments *services.PaymentService
}

type checkoutItem struct {
	ProductID uuid.UUID `json:"productId" binding:"required"`
	Quantity  int       `json:"quantity" binding:"required,min=1"`
}

// shippingAddress is captured per-order (FR-3.2). Every field the courier needs is
// required — an order that cannot be delivered is not a valid order.
type shippingAddress struct {
	RecipientName string `json:"recipientName" binding:"required"`
	Phone         string `json:"phone" binding:"required"`
	AddressLine   string `json:"addressLine" binding:"required"`
	City          string `json:"city" binding:"required"`
	PostalCode    string `json:"postalCode"`
}

// checkoutReq deliberately has no shippingCost field. Shipping is derived from the
// destination and the order's total weight, server-side, and is never accepted from
// the client — a client that could name its own shipping cost could name zero.
//
// An order is either shipped (courier + address) or collected at a grooming visit
// (pickupBookingId). Pickup ships nothing, so it is free and needs no address.
type checkoutReq struct {
	Items           []checkoutItem   `json:"items" binding:"required,min=1,dive"`
	Courier         string           `json:"courier"` // e.g. "JNE REG"
	Address         *shippingAddress `json:"address"`
	PickupBookingID *uuid.UUID       `json:"pickupBookingId"`
}

// PickupCourier is the courier name a pickup order carries, so lists that show the
// courier read sensibly without a special case.
const PickupCourier = "Ambil sekalian grooming"

// pickupBooking finds the user's booking an order can be collected at: their own,
// not cancelled or finished, and not a visit that is long past (a no-show left as
// "confirmed" must not become a pickup point).
func pickupBooking(tx *gorm.DB, userID, bookingID uuid.UUID) (*models.Booking, error) {
	var b models.Booking
	err := tx.Preload("Service.Partner").
		Where("id = ? AND user_id = ? AND status NOT IN ? AND starts_at > ?", bookingID, userID,
			[]models.BookingStatus{models.BookingCancelled, models.BookingCompleted},
			time.Now().Add(-12*time.Hour)).
		First(&b).Error
	if err != nil {
		return nil, errPickupUnavailable
	}
	return &b, nil
}

// Checkout implements FR-3 / FR-4.1 and the PRD's critical stock-safety
// requirement (§4A). The whole operation runs in one transaction; each product
// row is locked with SELECT ... FOR UPDATE so two simultaneous "Bayar" clicks
// cannot drive stock negative.
func (h *OrderHandler) Checkout(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req checkoutReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	if req.PickupBookingID == nil && (req.Courier == "" || req.Address == nil) {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	var order models.Order

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var productsTotal int64
		var orderItems []models.OrderItem
		var totalWeight int

		for _, item := range req.Items {
			var product models.Product
			// Row-level lock for the duration of the transaction.
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("id = ?", item.ProductID).
				First(&product).Error; err != nil {
				return errProductNotFound
			}

			if product.Stock < item.Quantity {
				return &outOfStockError{Product: product.Name, Available: product.Stock}
			}

			// Decrement stock atomically within the locked transaction.
			product.Stock -= item.Quantity
			product.Version++
			if err := tx.Save(&product).Error; err != nil {
				return err
			}

			productsTotal += product.Price * int64(item.Quantity)
			totalWeight += product.WeightGrams * item.Quantity
			orderItems = append(orderItems, models.OrderItem{
				ProductID:       product.ID,
				Quantity:        item.Quantity,
				PriceAtPurchase: product.Price,
			})
		}

		if req.PickupBookingID != nil {
			booking, err := pickupBooking(tx, userID, *req.PickupBookingID)
			if err != nil {
				return err
			}
			var buyer models.User
			if err := tx.First(&buyer, "id = ?", userID).Error; err != nil {
				return err
			}
			shop := booking.Service.Partner
			order = models.Order{
				UserID:          userID,
				TotalAmount:     productsTotal,
				Courier:         PickupCourier,
				RecipientName:   buyer.Name,
				Phone:           buyer.Phone,
				AddressLine:     strings.TrimSuffix(shop.Name+", "+shop.Address, ", "),
				City:            shop.City,
				PickupBookingID: &booking.ID,
				Status:          models.StatusWaitingForPayment,
				Items:           orderItems,
			}
			return tx.Create(&order).Error
		}

		// Shipping is computed here, from the destination and the weight we just
		// summed (FR-3.2). A failure aborts the checkout rather than falling back to
		// a guess — charging the wrong shipping is worse than asking the user to retry.
		if h.Shipping == nil {
			return errShippingUnavailable
		}
		shippingCost, err := h.Shipping.CalculateCost(req.Courier, req.Address.City, totalWeight)
		if err != nil {
			return errShippingUnavailable
		}

		order = models.Order{
			UserID:        userID,
			TotalAmount:   productsTotal + shippingCost,
			ShippingCost:  shippingCost,
			Courier:       req.Courier,
			RecipientName: req.Address.RecipientName,
			Phone:         req.Address.Phone,
			AddressLine:   req.Address.AddressLine,
			City:          req.Address.City,
			PostalCode:    req.Address.PostalCode,
			Status:        models.StatusWaitingForPayment,
			Items:         orderItems,
		}
		return tx.Create(&order).Error
	})

	if err != nil {
		var oos *outOfStockError
		if errors.As(err, &oos) {
			c.JSON(http.StatusConflict, gin.H{
				"error":     "Stok tidak cukup.",
				"product":   oos.Product,
				"available": oos.Available,
			})
			return
		}
		if errors.Is(err, errProductNotFound) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Ada produk yang sudah tidak tersedia."})
			return
		}
		if errors.Is(err, errPickupUnavailable) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Booking untuk ambil pesanan tidak ditemukan atau sudah selesai."})
			return
		}
		if errors.Is(err, errShippingUnavailable) {
			c.JSON(http.StatusBadGateway, gin.H{
				"error":   "Ongkir untuk alamat dan kurir ini belum bisa dihitung.",
				"courier": req.Courier,
				"city":    req.Address.City,
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Checkout gagal. Coba lagi, ya."})
		return
	}

	// At this point the order is created in waiting_for_payment. A real flow would
	// now create a payment session with Midtrans/Xendit and return the redirect/VA.
	c.JSON(http.StatusCreated, gin.H{
		"order":       order,
		"paymentHint": "create Midtrans/Xendit charge with order.id as external_id",
	})
}

// ListOrders implements FR-4.2: order history with real-time status.
func (h *OrderHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	var orders []models.Order
	if err := h.DB.Preload("Items").Where("user_id = ?", userID).
		Order("created_at desc").Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pesanan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

// Received is the buyer confirming delivery: shipped → completed (FR-4.2, the
// "I received it" action on design slide 39).
//
// StatusCompleted existed as a constant from the start with no code path that could
// ever set it, so the PRD's final status was unreachable. The buyer confirms rather
// than an admin or a courier feed, because the buyer is the only party here who knows
// the parcel arrived.
func (h *OrderHandler) Received(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	orderID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID pesanan tidak valid."})
		return
	}

	// The status predicate makes this a no-op on a repeat, and stops an order being
	// completed before it ships.
	res := h.DB.Model(&models.Order{}).
		Where("id = ? AND user_id = ? AND status = ?", orderID, userID, models.StatusShipped).
		Updates(map[string]any{
			"status":       models.StatusCompleted,
			"completed_at": time.Now(),
		})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pesanan gagal diperbarui."})
		return
	}
	if res.RowsAffected == 0 {
		// Could be someone else's order, a missing one, or one not yet shipped. A
		// single response avoids revealing which.
		c.JSON(http.StatusConflict, gin.H{
			"error": "Pesanan ini belum bisa dikonfirmasi diterima.",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true, "status": models.StatusCompleted})
}

// Pay creates (or returns) the gateway payment session for an order (FR-4.1).
//
// Deliberately a separate endpoint from Checkout rather than part of it. Checkout is
// a verified transaction that decrements stock; folding a network call to a third
// party into it would mean a gateway timeout could leave an order created with stock
// held and no way to pay, or force a rollback of work that succeeded. Here a failure
// costs nothing but a retry.
func (h *OrderHandler) Pay(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	if h.Payments == nil || !h.Payments.Configured() {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "Pembayaran belum diatur di server ini.",
		})
		return
	}

	orderID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID pesanan tidak valid."})
		return
	}

	var order models.Order
	if err := h.DB.Preload("Items").
		Where("id = ? AND user_id = ?", orderID, userID).
		First(&order).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pesanan tidak ditemukan."})
		return
	}

	if order.Status != models.StatusWaitingForPayment {
		c.JSON(http.StatusConflict, gin.H{
			"error":  "Pesanan ini tidak sedang menunggu pembayaran.",
			"status": order.Status,
		})
		return
	}

	// Idempotent: an order already has a session, so return it rather than asking the
	// gateway for a second one.
	if order.PaymentRedirectURL != "" {
		c.JSON(http.StatusOK, gin.H{
			"redirectUrl": order.PaymentRedirectURL,
			"token":       order.PaymentToken,
			"reused":      true,
		})
		return
	}

	items, err := h.paymentItems(order)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Rincian pembayaran gagal disiapkan."})
		return
	}

	var user models.User
	_ = h.DB.Select("name", "email", "phone").First(&user, "id = ?", userID).Error

	session, err := h.Payments.CreateSession(c.Request.Context(), services.PaymentRequest{
		OrderID:       order.ID.String(),
		GrossAmount:   order.TotalAmount,
		Items:         items,
		CustomerName:  firstNonEmpty(order.RecipientName, user.Name),
		CustomerEmail: user.Email,
		CustomerPhone: firstNonEmpty(order.Phone, user.Phone),
	})
	if err != nil {
		if errors.Is(err, services.ErrPaymentRejected) {
			c.JSON(http.StatusBadGateway, gin.H{"error": "Payment gateway menolak pesanan ini."})
			return
		}
		c.JSON(http.StatusBadGateway, gin.H{"error": "Payment gateway tidak bisa dihubungi."})
		return
	}

	if err := h.DB.Model(&order).Updates(map[string]any{
		"payment_token":        session.Token,
		"payment_redirect_url": session.RedirectURL,
	}).Error; err != nil {
		// The session exists at the gateway but we failed to record it. Returning it
		// anyway is better than losing it; the next request will create another.
		c.JSON(http.StatusOK, gin.H{
			"redirectUrl": session.RedirectURL,
			"token":       session.Token,
			"warning":     "session could not be saved",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"redirectUrl": session.RedirectURL,
		"token":       session.Token,
	})
}

// paymentItems turns an order into the lines Midtrans shows, including shipping.
// Their total must equal the order total or the gateway rejects the request, so
// shipping cannot be omitted.
func (h *OrderHandler) paymentItems(order models.Order) ([]services.PaymentItem, error) {
	items := make([]services.PaymentItem, 0, len(order.Items)+1)

	for _, item := range order.Items {
		name := "Item"
		var product models.Product
		if err := h.DB.Select("name").First(&product, "id = ?", item.ProductID).Error; err == nil {
			name = product.Name
		}
		items = append(items, services.PaymentItem{
			ID:       item.ProductID.String(),
			Name:     truncate(name, 50), // Midtrans caps item names at 50 characters
			Price:    item.PriceAtPurchase,
			Quantity: item.Quantity,
		})
	}

	if order.ShippingCost > 0 {
		items = append(items, services.PaymentItem{
			ID:       "shipping",
			Name:     truncate("Shipping · "+order.Courier, 50),
			Price:    order.ShippingCost,
			Quantity: 1,
		})
	}

	return items, nil
}

func truncate(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

// Get returns one of the caller's own orders (FR-4.2). Someone else's order and a
// nonexistent one both answer 404 so order ids cannot be probed.
func (h *OrderHandler) Get(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	orderID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID pesanan tidak valid."})
		return
	}

	var order models.Order
	if err := h.DB.Preload("Items").
		Where("id = ? AND user_id = ?", orderID, userID).
		First(&order).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pesanan tidak ditemukan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"order": order})
}

var (
	errProductNotFound     = errors.New("product not found")
	errShippingUnavailable = errors.New("shipping cost unavailable")
	errPickupUnavailable   = errors.New("pickup booking unavailable")
)

type outOfStockError struct {
	Product   string
	Available int
}

func (e *outOfStockError) Error() string { return "insufficient stock for " + e.Product }
