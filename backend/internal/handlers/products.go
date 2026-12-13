package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type ProductHandler struct {
	DB *gorm.DB
}

// List implements FR-2.1 / FR-2.2: filter by pet_category, category, and text search.
func (h *ProductHandler) List(c *gin.Context) {
	q := h.DB.Model(&models.Product{})

	if pc := c.Query("petCategory"); pc != "" {
		q = q.Where("pet_category = ?", pc)
	}
	if cat := c.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if search := c.Query("q"); search != "" {
		like := "%" + search + "%"
		q = q.Where("name ILIKE ? OR brand ILIKE ? OR description ILIKE ?", like, like, like)
	}

	var products []models.Product
	if err := q.Order("rating desc").Find(&products).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Produk gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"products": products})
}

func (h *ProductHandler) Get(c *gin.Context) {
	id := c.Param("id")
	var product models.Product
	if err := h.DB.Where("id = ?", id).First(&product).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Produk tidak ditemukan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"product": product})
}
