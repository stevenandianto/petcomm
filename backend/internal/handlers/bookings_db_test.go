package handlers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/database"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// Fixed clock: Monday 14 Dec 2026, 08:00 Jakarta. Tomorrow 10.00 is always bookable.
var bookingNow = time.Date(2026, 12, 14, 8, 0, 0, 0, jakarta)
var tomorrow10 = time.Date(2026, 12, 15, 10, 0, 0, 0, jakarta)

func bookingRouter(db *gorm.DB, userIDFor func(*http.Request) uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := &BookingHandler{DB: db, Now: func() time.Time { return bookingNow }}
	r := gin.New()
	auth := func(c *gin.Context) { c.Set("userID", userIDFor(c.Request)) }
	r.GET("/services/:id/slots", h.Slots)
	r.POST("/bookings", auth, h.Create)
	r.GET("/bookings", auth, h.List)
	r.POST("/bookings/:id/cancel", auth, h.Cancel)
	r.POST("/admin/bookings/:id/advance", h.Advance)
	r.POST("/admin/bookings/:id/cancel", h.AdminCancel)
	return r
}

func makeService(t *testing.T, db *gorm.DB, capacity int, petCategory string) models.Service {
	t.Helper()
	shop, err := database.DefaultPartner(db)
	if err != nil {
		t.Fatalf("default partner: %v", err)
	}
	s := models.Service{PartnerID: shop.ID, Kind: "grooming", Name: "Test Grooming", Price: 85000, DurationMinutes: 60, Capacity: capacity, PetCategory: petCategory}
	if err := db.Create(&s).Error; err != nil {
		t.Fatalf("create service: %v", err)
	}
	return s
}

func makePet(t *testing.T, db *gorm.DB, userID uuid.UUID, petType models.PetType) models.Pet {
	t.Helper()
	p := models.Pet{UserID: userID, Name: "Mochi", PetType: petType}
	if err := db.Create(&p).Error; err != nil {
		t.Fatalf("create pet: %v", err)
	}
	return p
}

func doJSON(r *gin.Engine, method, path, user string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Test-User", user)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func bookBody(serviceID, petID uuid.UUID, at time.Time) map[string]any {
	return map[string]any{"serviceId": serviceID, "petId": petID, "startsAt": at.Format(time.RFC3339)}
}

func TestConcurrentBookingNeverOverfillsSlot(t *testing.T) {
	db := requireDB(t)
	const capacity, customers = 2, 20
	service := makeService(t, db, capacity, "")

	users := make([]models.User, customers)
	pets := make([]models.Pet, customers)
	for i := range users {
		users[i] = makeUser(t, db, fmt.Sprintf("booker%d@example.test", i), models.RoleCustomer)
		pets[i] = makePet(t, db, users[i].ID, models.PetCat)
	}
	router := bookingRouter(db, func(r *http.Request) uuid.UUID {
		var idx int
		_, _ = fmt.Sscanf(r.Header.Get("X-Test-User"), "%d", &idx)
		return users[idx].ID
	})

	var start, done sync.WaitGroup
	start.Add(1)
	codes := make([]int, customers)
	for i := 0; i < customers; i++ {
		done.Add(1)
		go func(i int) {
			defer done.Done()
			start.Wait()
			codes[i] = doJSON(router, http.MethodPost, "/bookings", fmt.Sprint(i), bookBody(service.ID, pets[i].ID, tomorrow10)).Code
		}(i)
	}
	start.Done()
	done.Wait()

	created := 0
	for _, code := range codes {
		switch code {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
		default:
			t.Errorf("unexpected status %d", code)
		}
	}
	var stored int64
	db.Model(&models.Booking{}).Where("service_id = ?", service.ID).Count(&stored)
	if created != capacity || stored != capacity {
		t.Fatalf("want %d bookings, got %d created and %d stored", capacity, created, stored)
	}
}

func TestBookingRules(t *testing.T) {
	db := requireDB(t)
	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	other := makeUser(t, db, "other@example.test", models.RoleCustomer)
	cat := makePet(t, db, owner.ID, models.PetCat)
	dog := makePet(t, db, owner.ID, models.PetDog)
	strangerPet := makePet(t, db, other.ID, models.PetCat)
	catOnly := makeService(t, db, 3, "cat")
	users := map[string]uuid.UUID{"owner": owner.ID, "other": other.ID}
	router := bookingRouter(db, func(r *http.Request) uuid.UUID { return users[r.Header.Get("X-Test-User")] })

	cases := []struct {
		name string
		body map[string]any
		want int
	}{
		{"wrong pet type", bookBody(catOnly.ID, dog.ID, tomorrow10), http.StatusBadRequest},
		{"someone else's pet", bookBody(catOnly.ID, strangerPet.ID, tomorrow10), http.StatusBadRequest},
		{"past slot", bookBody(catOnly.ID, cat.ID, bookingNow.Add(-time.Hour)), http.StatusBadRequest},
		{"outside opening hours", bookBody(catOnly.ID, cat.ID, tomorrow10.Add(8*time.Hour)), http.StatusBadRequest},
		{"not on the hour", bookBody(catOnly.ID, cat.ID, tomorrow10.Add(30*time.Minute)), http.StatusBadRequest},
		{"too far ahead", bookBody(catOnly.ID, cat.ID, tomorrow10.AddDate(0, 0, 40)), http.StatusBadRequest},
		{"ok", bookBody(catOnly.ID, cat.ID, tomorrow10), http.StatusCreated},
		{"same pet same time", bookBody(catOnly.ID, cat.ID, tomorrow10), http.StatusConflict},
	}
	for _, tc := range cases {
		if got := doJSON(router, http.MethodPost, "/bookings", "owner", tc.body).Code; got != tc.want {
			t.Errorf("%s: want %d, got %d", tc.name, tc.want, got)
		}
	}

	// The slot list counts the booking just made.
	w := doJSON(router, http.MethodGet, fmt.Sprintf("/services/%s/slots?date=2026-12-15", catOnly.ID), "owner", nil)
	var slots struct{ Slots []slot }
	_ = json.Unmarshal(w.Body.Bytes(), &slots)
	if len(slots.Slots) != lastSlotHour-firstSlotHour+1 {
		t.Fatalf("want a full day of slots, got %d", len(slots.Slots))
	}
	for _, s := range slots.Slots {
		want := 3
		if s.StartsAt.Equal(tomorrow10) {
			want = 2
		}
		if s.Available != want {
			t.Errorf("slot %s: want %d left, got %d", s.StartsAt, want, s.Available)
		}
	}
}

func TestBookingLifecycle(t *testing.T) {
	db := requireDB(t)
	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	other := makeUser(t, db, "other@example.test", models.RoleCustomer)
	pet := makePet(t, db, owner.ID, models.PetCat)
	service := makeService(t, db, 1, "")
	users := map[string]uuid.UUID{"owner": owner.ID, "other": other.ID}
	router := bookingRouter(db, func(r *http.Request) uuid.UUID { return users[r.Header.Get("X-Test-User")] })

	book := func(at time.Time) uuid.UUID {
		w := doJSON(router, http.MethodPost, "/bookings", "owner", bookBody(service.ID, pet.ID, at))
		if w.Code != http.StatusCreated {
			t.Fatalf("book: %d %s", w.Code, w.Body)
		}
		var out struct{ Booking models.Booking }
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		return out.Booking.ID
	}

	// Cancelling frees the slot, and only the owner can cancel.
	first := book(tomorrow10)
	if code := doJSON(router, http.MethodPost, "/bookings/"+first.String()+"/cancel", "other", nil).Code; code != http.StatusNotFound {
		t.Fatalf("stranger cancel: want 404, got %d", code)
	}
	if code := doJSON(router, http.MethodPost, "/bookings/"+first.String()+"/cancel", "owner", nil).Code; code != http.StatusOK {
		t.Fatalf("cancel: want 200, got %d", code)
	}
	second := book(tomorrow10)

	// The shop walks it through every step, then it stops.
	for _, want := range []models.BookingStatus{models.BookingCheckedIn, models.BookingInProgress, models.BookingReadyForPickup, models.BookingCompleted} {
		w := doJSON(router, http.MethodPost, "/admin/bookings/"+second.String()+"/advance", "", nil)
		var out struct{ Status models.BookingStatus }
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		if w.Code != http.StatusOK || out.Status != want {
			t.Fatalf("advance: want %s, got %d %s", want, w.Code, out.Status)
		}
	}
	if code := doJSON(router, http.MethodPost, "/admin/bookings/"+second.String()+"/advance", "", nil).Code; code != http.StatusConflict {
		t.Fatalf("advance past completed: want 409, got %d", code)
	}
	if code := doJSON(router, http.MethodPost, "/bookings/"+second.String()+"/cancel", "owner", nil).Code; code != http.StatusConflict {
		t.Fatalf("cancel completed: want 409, got %d", code)
	}

	// Deleting the pet takes its bookings with it rather than failing.
	if err := db.Delete(&models.Pet{}, "id = ?", pet.ID).Error; err != nil {
		t.Fatalf("delete pet with bookings: %v", err)
	}
}
