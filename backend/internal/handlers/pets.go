package handlers

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

type PetHandler struct {
	DB      *gorm.DB
	Uploads *services.PhotoStore
}

// petReq covers the five fields the PRD asks for (FR-1.2): Nama, Jenis Hewan, Ras,
// Umur, Foto. petType is constrained to the enum because it must match a product's
// pet_category for personalisation to find anything.
type petReq struct {
	Name     string  `json:"name" binding:"required,max=60"`
	PetType  string  `json:"petType" binding:"required,oneof=cat dog rabbit bird fish other"`
	Breed    string  `json:"breed" binding:"max=60"`
	AgeYears float64 `json:"ageYears" binding:"gte=0,lte=40"`
}

// Create implements FR-1.2: a logged-in user adds a pet profile. The pet_type drives
// homepage personalisation (FR-1.3 / UVP).
func (h *PetHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req petReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	pet := models.Pet{
		UserID:   userID,
		Name:     req.Name,
		PetType:  models.PetType(req.PetType),
		Breed:    req.Breed,
		AgeYears: int(req.AgeYears),
	}
	if err := h.DB.Create(&pet).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data hewan gagal disimpan."})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"pet": pet})
}

func (h *PetHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	var pets []models.Pet
	if err := h.DB.Where("user_id = ?", userID).Order("id").Find(&pets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data hewan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"pets": pets})
}

func (h *PetHandler) Update(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}

	var req petReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	// Assigning named fields rather than passing the request through to Updates():
	// a map-based update would let a caller set user_id and hand their pet to
	// someone else.
	pet.Name = req.Name
	pet.PetType = models.PetType(req.PetType)
	pet.Breed = req.Breed
	pet.AgeYears = int(req.AgeYears)

	if err := h.DB.Save(&pet).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data hewan gagal diperbarui."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"pet": pet})
}

func (h *PetHandler) Delete(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}

	if err := h.DB.Delete(&models.Pet{}, "id = ?", pet.ID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data hewan gagal dihapus."})
		return
	}
	// Best-effort: an orphaned file is untidy, not a failure worth reporting.
	if h.Uploads != nil && pet.PhotoURL != "" {
		_ = h.Uploads.Remove(pet.PhotoURL)
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// UploadPhoto implements the "Foto" half of FR-1.2.
func (h *PetHandler) UploadPhoto(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	if h.Uploads == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Unggah foto belum diatur di server ini."})
		return
	}

	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}

	file, err := c.FormFile("photo")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pilih foto dulu, ya."})
		return
	}

	url, err := h.Uploads.Save(file)
	switch {
	case errors.Is(err, services.ErrPhotoTooLarge):
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{
			"error":   "Gambar ini terlalu besar.",
			"maxSize": h.Uploads.MaxBytes,
		})
		return
	case errors.Is(err, services.ErrPhotoUnsupported):
		c.JSON(http.StatusUnsupportedMediaType, gin.H{
			"error": "Hanya gambar JPEG, PNG, dan WebP yang bisa diunggah.",
		})
		return
	case err != nil:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gambar gagal disimpan."})
		return
	}

	previous := pet.PhotoURL
	pet.PhotoURL = url
	if err := h.DB.Save(&pet).Error; err != nil {
		// Don't leave a file behind that no row points at.
		_ = h.Uploads.Remove(url)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data hewan gagal diperbarui."})
		return
	}
	if previous != "" && previous != url {
		_ = h.Uploads.Remove(previous)
	}

	c.JSON(http.StatusOK, gin.H{"pet": pet})
}

// ownedPet loads the pet named in the path, but only if it belongs to the caller.
// A missing pet and someone else's pet both return 404: distinguishing them would
// leak which pet ids exist.
func (h *PetHandler) ownedPet(c *gin.Context, userID uuid.UUID) (models.Pet, bool) {
	petID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID hewan tidak valid."})
		return models.Pet{}, false
	}

	var pet models.Pet
	if err := h.DB.Where("id = ? AND user_id = ?", petID, userID).First(&pet).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Data hewan tidak ditemukan."})
		return models.Pet{}, false
	}
	return pet, true
}
