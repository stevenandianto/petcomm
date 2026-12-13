package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type AddressHandler struct {
	DB *gorm.DB
}

type addressReq struct {
	Label         string `json:"label" binding:"required,max=40"`
	RecipientName string `json:"recipientName" binding:"required,max=80"`
	Phone         string `json:"phone" binding:"required,max=25"`
	AddressLine   string `json:"addressLine" binding:"required,max=200"`
	City          string `json:"city" binding:"required,max=60"`
	PostalCode    string `json:"postalCode" binding:"max=10"`
	IsDefault     bool   `json:"isDefault"`
}

func (h *AddressHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var addresses []models.Address
	if err := h.DB.Where("user_id = ?", userID).
		Order("is_default desc, created_at").
		Find(&addresses).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Alamat gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"addresses": addresses})
}

func (h *AddressHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req addressReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	address := models.Address{
		UserID:        userID,
		Label:         req.Label,
		RecipientName: req.RecipientName,
		Phone:         req.Phone,
		AddressLine:   req.AddressLine,
		City:          req.City,
		PostalCode:    req.PostalCode,
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		// The first address a user saves becomes the default whether they asked or
		// not, so checkout always has something preselected.
		var count int64
		if err := tx.Model(&models.Address{}).Where("user_id = ?", userID).Count(&count).Error; err != nil {
			return err
		}
		address.IsDefault = req.IsDefault || count == 0

		if address.IsDefault {
			if err := clearDefault(tx, userID); err != nil {
				return err
			}
		}
		return tx.Create(&address).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Alamat gagal disimpan."})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"address": address})
}

func (h *AddressHandler) Update(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	address, ok := h.owned(c, userID)
	if !ok {
		return
	}

	var req addressReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if req.IsDefault && !address.IsDefault {
			if err := clearDefault(tx, userID); err != nil {
				return err
			}
		}
		// Named assignment rather than Updates(map): a map would let a caller set
		// user_id and move the address to another account.
		address.Label = req.Label
		address.RecipientName = req.RecipientName
		address.Phone = req.Phone
		address.AddressLine = req.AddressLine
		address.City = req.City
		address.PostalCode = req.PostalCode
		// Unchecking the box on the only default would leave the user with none, so
		// the flag can be set here but not cleared.
		if req.IsDefault {
			address.IsDefault = true
		}
		return tx.Save(&address).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Alamat gagal diperbarui."})
		return
	}

	c.JSON(http.StatusOK, gin.H{"address": address})
}

func (h *AddressHandler) Delete(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	address, ok := h.owned(c, userID)
	if !ok {
		return
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Delete(&models.Address{}, "id = ?", address.ID).Error; err != nil {
			return err
		}
		// Deleting the default would otherwise leave every remaining address
		// unselected, and checkout with nothing preselected.
		if !address.IsDefault {
			return nil
		}
		var next models.Address
		err := tx.Where("user_id = ?", userID).Order("created_at").First(&next).Error
		if err != nil {
			// No addresses left; nothing to promote.
			return nil
		}
		return tx.Model(&next).Update("is_default", true).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Alamat gagal dihapus."})
		return
	}

	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// clearDefault unsets the current default so the partial unique index in migration
// 0005 is never violated.
func clearDefault(tx *gorm.DB, userID uuid.UUID) error {
	return tx.Model(&models.Address{}).
		Where("user_id = ? AND is_default", userID).
		Update("is_default", false).Error
}

// owned mirrors PetHandler.ownedPet: someone else's address and a nonexistent one
// both answer 404, so ids cannot be probed.
func (h *AddressHandler) owned(c *gin.Context, userID uuid.UUID) (models.Address, bool) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID alamat tidak valid."})
		return models.Address{}, false
	}

	var address models.Address
	if err := h.DB.Where("id = ? AND user_id = ?", id, userID).First(&address).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Alamat tidak ditemukan."})
		return models.Address{}, false
	}
	return address, true
}
