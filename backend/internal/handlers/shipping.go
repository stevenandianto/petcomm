package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/stevenandianto/petcomm/backend/internal/services"
)

type ShippingHandler struct {
	Shipping *services.ShippingService
}

// Quotes prices every courier serving a destination for a given total weight
// (FR-3.2).
//
// Read-only and derived entirely from its query parameters — no user data is
// involved — so it sits on the authenticated group only to keep the rate table from
// being trivially scraped, not because it needs the identity.
func (h *ShippingHandler) Quotes(c *gin.Context) {
	city := c.Query("city")
	if city == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "city is required"})
		return
	}

	weight, err := strconv.Atoi(c.DefaultQuery("weightGrams", "0"))
	if err != nil || weight < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "weightGrams must be a non-negative integer"})
		return
	}

	quotes, err := h.Shipping.Quotes(city, weight)
	if err != nil {
		if errors.Is(err, services.ErrUnknownCity) {
			// 200 with an explanation rather than an error status: an unserviceable
			// address is a normal thing for a user to type, not a failed request.
			c.JSON(http.StatusOK, gin.H{
				"quotes": []services.Quote{},
				"error":  "we don't ship to that city yet",
				"cities": h.Shipping.Cities(),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not price shipping"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"quotes": quotes})
}

// Cities lists destinations that can be priced, so the address form can offer them
// instead of letting someone save a city that checkout will later reject.
func (h *ShippingHandler) Cities(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"cities": h.Shipping.Cities()})
}
