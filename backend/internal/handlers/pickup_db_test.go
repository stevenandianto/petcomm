package handlers

import (
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// An order collected at a grooming visit ships nothing: it costs no shipping, holds
// the shop as its address, shows on the booking, and only the booking's owner can
// use a booking that is still ahead.
func TestPickupAtBooking(t *testing.T) {
	db := requireDB(t)
	buyer := makeUser(t, db, "buyer@example.com", models.RoleCustomer)
	other := makeUser(t, db, "other@example.com", models.RoleCustomer)
	product := makeProduct(t, db, "Pasir", 50000, 5)
	svc := makeService(t, db, 2, "cat")
	pet := makePet(t, db, buyer.ID, models.PetCat)

	visit := models.Booking{UserID: buyer.ID, PetID: pet.ID, ServiceID: svc.ID, StartsAt: time.Now().Add(48 * time.Hour), Price: svc.Price}
	past := models.Booking{UserID: buyer.ID, PetID: pet.ID, ServiceID: svc.ID, StartsAt: time.Now().Add(-72 * time.Hour), Price: svc.Price}
	for _, b := range []*models.Booking{&visit, &past} {
		if err := db.Create(b).Error; err != nil {
			t.Fatalf("create booking: %v", err)
		}
	}

	users := map[string]uuid.UUID{"buyer": buyer.ID, "other": other.ID}
	r := bookingRouter(db, func(req *http.Request) uuid.UUID { return users[req.Header.Get("X-Test-User")] })
	orders := &OrderHandler{DB: db}
	auth := func(c *gin.Context) { c.Set("userID", users[c.Request.Header.Get("X-Test-User")]) }
	r.POST("/orders/checkout", auth, orders.Checkout)

	body := func(booking uuid.UUID) map[string]any {
		return map[string]any{
			"items":           []map[string]any{{"productId": product.ID, "quantity": 2}},
			"pickupBookingId": booking,
		}
	}

	if w := doJSON(r, http.MethodPost, "/orders/checkout", "other", body(visit.ID)); w.Code != http.StatusBadRequest {
		t.Fatalf("someone else's booking: got %d, want 400", w.Code)
	}
	if w := doJSON(r, http.MethodPost, "/orders/checkout", "buyer", body(past.ID)); w.Code != http.StatusBadRequest {
		t.Fatalf("past booking: got %d, want 400", w.Code)
	}
	w := doJSON(r, http.MethodPost, "/orders/checkout", "buyer", body(visit.ID))
	if w.Code != http.StatusCreated {
		t.Fatalf("pickup checkout: got %d %s", w.Code, w.Body)
	}

	var order models.Order
	if err := db.Where("user_id = ?", buyer.ID).First(&order).Error; err != nil {
		t.Fatalf("load order: %v", err)
	}
	if order.ShippingCost != 0 || order.TotalAmount != 100000 || order.Courier != PickupCourier {
		t.Fatalf("pickup order: shipping %d total %d courier %q", order.ShippingCost, order.TotalAmount, order.Courier)
	}
	if order.PickupBookingID == nil || *order.PickupBookingID != visit.ID {
		t.Fatalf("pickup booking not recorded")
	}

	list := decode[struct {
		Bookings []models.Booking `json:"bookings"`
	}](t, doJSON(r, http.MethodGet, "/bookings", "buyer", nil))
	for _, b := range list.Bookings {
		if b.ID == visit.ID {
			if len(b.PickupOrders) != 1 || b.PickupOrders[0].Items[0].ProductName != "Pasir" {
				t.Fatalf("booking pickup orders: %+v", b.PickupOrders)
			}
			return
		}
	}
	t.Fatalf("booking missing from list")
}
