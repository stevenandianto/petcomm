package handlers

import (
	"errors"
	"net/http"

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
}

type checkoutItem struct {
	ProductID uuid.UUID `json:"productId" binding:"required"`
	Quantity  int       `json:"quantity" binding:"required,min=1"`
}

type checkoutReq struct {
	Items        []checkoutItem `json:"items" binding:"required,min=1"`
	Courier      string         `json:"courier"`      // e.g. "JNE REG"
	DestCity     string         `json:"destCity"`     // for ongkir calculation
	ShippingCost int64          `json:"shippingCost"` // client-supplied estimate; recomputed server-side
}

// Checkout implements FR-3 / FR-4.1 and the PRD's critical stock-safety
// requirement (§4A). The whole operation runs in one transaction; each product
// row is locked with SELECT ... FOR UPDATE so two simultaneous "Bayar" clicks
// cannot drive stock negative.
func (h *OrderHandler) Checkout(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req checkoutReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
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

		// Recompute shipping server-side via the courier integration (FR-3.2).
		shippingCost := req.ShippingCost
		if h.Shipping != nil && req.DestCity != "" {
			if cost, err := h.Shipping.CalculateCost(req.Courier, req.DestCity, totalWeight); err == nil {
				shippingCost = cost
			}
		}

		order = models.Order{
			UserID:       userID,
			TotalAmount:  productsTotal + shippingCost,
			ShippingCost: shippingCost,
			Courier:      req.Courier,
			Status:       models.StatusWaitingForPayment,
			Items:        orderItems,
		}
		return tx.Create(&order).Error
	})

	if err != nil {
		var oos *outOfStockError
		if errors.As(err, &oos) {
			c.JSON(http.StatusConflict, gin.H{
				"error":     "insufficient stock",
				"product":   oos.Product,
				"available": oos.Available,
			})
			return
		}
		if errors.Is(err, errProductNotFound) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "one or more products not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "checkout failed"})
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
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not fetch orders"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

var errProductNotFound = errors.New("product not found")

type outOfStockError struct {
	Product   string
	Available int
}

func (e *outOfStockError) Error() string { return "insufficient stock for " + e.Product }
