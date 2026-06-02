package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type PetHandler struct {
	DB *gorm.DB
}

type createPetReq struct {
	Name     string `json:"name" binding:"required"`
	PetType  string `json:"petType" binding:"required"`
	Breed    string `json:"breed"`
	AgeYears int    `json:"ageYears"`
	PhotoURL string `json:"photoUrl"`
}

// Create implements FR-1.2: a logged-in user adds a pet profile. The pet_type
// drives homepage personalization (FR-1.3 / UVP).
func (h *PetHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req createPetReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	pet := models.Pet{
		UserID:   userID,
		Name:     req.Name,
		PetType:  req.PetType,
		Breed:    req.Breed,
		AgeYears: req.AgeYears,
		PhotoURL: req.PhotoURL,
	}
	if err := h.DB.Create(&pet).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create pet"})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"pet": pet})
}

func (h *PetHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	var pets []models.Pet
	if err := h.DB.Where("user_id = ?", userID).Find(&pets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not fetch pets"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"pets": pets})
}
