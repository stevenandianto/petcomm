package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// AdminHandler covers the minimal admin panel API (PRD §4): product CRUD + stock,
// and order management (mark shipped with a tracking number).
type AdminHandler struct {
	DB *gorm.DB
}

func (h *AdminHandler) CreateProduct(c *gin.Context) {
	var p models.Product
	if err := c.ShouldBindJSON(&p); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.DB.Create(&p).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create product"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"product": p})
}

func (h *AdminHandler) UpdateProduct(c *gin.Context) {
	id := c.Param("id")
	var p models.Product
	if err := h.DB.Where("id = ?", id).First(&p).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "product not found"})
		return
	}
	var body map[string]interface{}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	delete(body, "id")
	delete(body, "version")
	if err := h.DB.Model(&p).Updates(body).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update product"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"product": p})
}

func (h *AdminHandler) DeleteProduct(c *gin.Context) {
	id := c.Param("id")
	if err := h.DB.Where("id = ?", id).Delete(&models.Product{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not delete product"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *AdminHandler) ListPaidOrders(c *gin.Context) {
	var orders []models.Order
	if err := h.DB.Preload("Items").Where("status = ?", models.StatusPaid).
		Order("created_at asc").Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not fetch orders"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

type shipReq struct {
	TrackingNumber string `json:"trackingNumber" binding:"required"`
	Courier        string `json:"courier"`
}

// ShipOrder moves a paid order to "shipped" with a courier tracking number (PRD §4).
func (h *AdminHandler) ShipOrder(c *gin.Context) {
	id := c.Param("id")
	var req shipReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	updates := map[string]interface{}{
		"status":          models.StatusShipped,
		"tracking_number": req.TrackingNumber,
		"shipped_at":      time.Now(),
	}
	if req.Courier != "" {
		updates["courier"] = req.Courier
	}
	res := h.DB.Model(&models.Order{}).
		Where("id = ? AND status = ?", id, models.StatusPaid).
		Updates(updates)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update order"})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "order not found or not in paid state"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
