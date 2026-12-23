package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// AdminHandler covers the minimal admin panel API (PRD §4): product CRUD + stock,
// and order management (mark shipped with a tracking number).
type AdminHandler struct {
	DB *gorm.DB
}

// productReq is the only shape the admin API accepts for a product.
//
// Binding into models.Product directly, or applying a map with Updates(), let a caller
// set any column — including `version`, and `stock` in ways the checkout path assumes
// only it controls. Naming the writable fields explicitly is the point.
//
// petCategory and category are constrained to the catalog's own vocabularies: a
// product filed under a value the UI never offers is invisible, the mirror of the
// unvalidated petType that made pet profiles personalise to nothing.
type productReq struct {
	Brand       string `json:"brand" binding:"max=60"`
	Name        string `json:"name" binding:"required,max=120"`
	Description string `json:"description" binding:"max=2000"`
	// Prices are integer rupiah. Zero is allowed for a giveaway; negative is not.
	Price int64 `json:"price" binding:"gte=0"`
	Stock int   `json:"stock" binding:"gte=0"`
	// Shipping is billed by weight, so a product without one cannot be quoted.
	WeightGrams int    `json:"weightGrams" binding:"required,gte=1,lte=100000"`
	Category    string `json:"category" binding:"required,oneof=food treats toys health accessories grooming"`
	PetCategory string `json:"petCategory" binding:"required,oneof=cat dog rabbit bird fish other"`
}

func (h *AdminHandler) CreateProduct(c *gin.Context) {
	var req productReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	product := models.Product{
		Brand:       req.Brand,
		Name:        req.Name,
		Description: req.Description,
		Price:       req.Price,
		Stock:       req.Stock,
		WeightGrams: req.WeightGrams,
		Category:    req.Category,
		PetCategory: req.PetCategory,
		// Rating and ReviewCount are not settable here: they would be derived from
		// real reviews, and there is no review system to derive them from.
	}
	if err := h.DB.Create(&product).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Produk gagal dibuat."})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"product": product})
}

func (h *AdminHandler) UpdateProduct(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID produk tidak valid."})
		return
	}

	var product models.Product
	if err := h.DB.First(&product, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Produk tidak ditemukan."})
		return
	}

	var req productReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	product.Brand = req.Brand
	product.Name = req.Name
	product.Description = req.Description
	product.Price = req.Price
	product.Stock = req.Stock
	product.WeightGrams = req.WeightGrams
	product.Category = req.Category
	product.PetCategory = req.PetCategory

	if err := h.DB.Save(&product).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Produk gagal diperbarui."})
		return
	}
	// Returns the row as saved, rather than the pre-update copy the map-based version
	// responded with.
	c.JSON(http.StatusOK, gin.H{"product": product})
}

func (h *AdminHandler) DeleteProduct(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID produk tidak valid."})
		return
	}

	res := h.DB.Delete(&models.Product{}, "id = ?", id)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Produk gagal dihapus."})
		return
	}
	// Previously this reported success for a product that never existed, so a typo in
	// the id looked like a completed deletion.
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Produk tidak ditemukan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// ListOrders returns orders for the admin queue, optionally filtered by status.
//
// PRD §4 only asks to see paid orders, but an operator with no way to look at what
// they already shipped cannot check their own work — or find the order a customer is
// phoning about.
func (h *AdminHandler) ListOrders(c *gin.Context) {
	query := h.DB.Preload("Items").Order("created_at desc")

	if status := c.Query("status"); status != "" {
		valid := map[string]bool{
			string(models.StatusWaitingForPayment): true,
			string(models.StatusPaid):              true,
			string(models.StatusShipped):           true,
			string(models.StatusCompleted):         true,
			string(models.StatusCancelled):         true,
		}
		if !valid[status] {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Status tidak dikenal."})
			return
		}
		query = query.Where("status = ?", status)
	}

	// Bounded: the admin queue must not turn into an unpaginated dump of every order
	// once this has real traffic. Proper paging is still outstanding.
	const limit = 200
	var orders []models.Order
	if err := query.Limit(limit).Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pesanan gagal dimuat."})
		return
	}

	c.JSON(http.StatusOK, gin.H{"orders": orders, "limit": limit})
}

func (h *AdminHandler) ListPaidOrders(c *gin.Context) {
	var orders []models.Order
	if err := h.DB.Preload("Items").Where("status = ?", models.StatusPaid).
		Order("created_at asc").Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pesanan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

type shipReq struct {
	// TrackingNumber may be empty only for an order collected at a grooming visit,
	// where "shipped" means it is packed and waiting at the shop.
	TrackingNumber string `json:"trackingNumber" binding:"omitempty,min=4,max=60"`
	Courier        string `json:"courier" binding:"max=40"`
}

// ShipOrder moves a paid order to "shipped" with a courier tracking number (PRD §4).
func (h *AdminHandler) ShipOrder(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID pesanan tidak valid."})
		return
	}

	var req shipReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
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
	if req.TrackingNumber == "" {
		var pickups int64
		h.DB.Model(&models.Order{}).Where("id = ? AND pickup_booking_id IS NOT NULL", id).Count(&pickups)
		if pickups == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Nomor resi wajib diisi untuk pesanan yang dikirim."})
			return
		}
	}
	res := h.DB.Model(&models.Order{}).
		Where("id = ? AND status = ?", id, models.StatusPaid).
		Updates(updates)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pesanan gagal diperbarui."})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Pesanan tidak ditemukan atau belum dibayar."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
