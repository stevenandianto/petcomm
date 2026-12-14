package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/database"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

func partnerRouter(db *gorm.DB, userID uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	clock := func() time.Time { return bookingNow }
	p := &PartnerHandler{DB: db, Now: clock}
	b := &BookingHandler{DB: db, Now: clock}
	r := gin.New()
	auth := func(c *gin.Context) { c.Set("userID", userID) }
	r.GET("/services", b.ListServices)
	r.GET("/services/:id/slots", b.Slots)
	r.POST("/bookings", auth, b.Create)
	r.GET("/admin/bookings", b.AdminList)
	r.GET("/admin/summary", p.Summary)
	r.GET("/admin/services", p.ListServices)
	r.POST("/admin/services", p.CreateService)
	r.PUT("/admin/services/:id", p.UpdateService)
	r.GET("/admin/customers", p.Customers)
	return r
}

func decode[T any](t *testing.T, w *httptest.ResponseRecorder) T {
	t.Helper()
	var out T
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode %s: %v", w.Body.String(), err)
	}
	return out
}

func makeBooking(t *testing.T, db *gorm.DB, user models.User, pet models.Pet, service models.Service,
	at time.Time, status models.BookingStatus, paidAt *time.Time) models.Booking {
	t.Helper()
	b := models.Booking{UserID: user.ID, PetID: pet.ID, ServiceID: service.ID, StartsAt: at,
		Price: service.Price, Status: status, PaidAt: paidAt}
	if err := db.Create(&b).Error; err != nil {
		t.Fatalf("create booking: %v", err)
	}
	return b
}

func TestPartnerManagesServices(t *testing.T) {
	db := requireDB(t)
	user := makeUser(t, db, "pet@example.test", models.RoleCustomer)
	pet := makePet(t, db, user.ID, models.PetCat)
	r := partnerRouter(db, user.ID)
	shop, err := database.DefaultPartner(db)
	if err != nil {
		t.Fatal(err)
	}

	body := map[string]any{"kind": "grooming", "name": " Spa Kucing ", "price": 200000,
		"durationMinutes": 90, "capacity": 1, "petCategory": "cat", "inactive": true}
	if w := doJSON(r, http.MethodPost, "/admin/services", "", body); w.Code != http.StatusBadRequest {
		t.Fatalf("admin create without a shop: want 400, got %d %s", w.Code, w.Body)
	}
	body["partnerId"] = shop.ID
	w := doJSON(r, http.MethodPost, "/admin/services", "", body)
	if w.Code != http.StatusCreated {
		t.Fatalf("create: want 201, got %d %s", w.Code, w.Body)
	}
	created := decode[struct{ Service models.Service }](t, w).Service
	if !created.Inactive || created.Name != "Spa Kucing" {
		t.Fatalf("created %+v: want inactive with a trimmed name", created)
	}
	var stored models.Service
	db.First(&stored, "id = ?", created.ID)
	if !stored.Inactive {
		t.Fatal("inactive was not stored")
	}

	// Switched off: hidden from customers and not bookable.
	if list := decode[struct{ Services []models.Service }](t, doJSON(r, http.MethodGet, "/services", "", nil)); len(list.Services) != 0 {
		t.Errorf("public list shows an inactive service: %+v", list.Services)
	}
	if w := doJSON(r, http.MethodGet, "/services/"+created.ID.String()+"/slots?date=2026-12-15", "", nil); w.Code != http.StatusNotFound {
		t.Errorf("slots of an inactive service: want 404, got %d", w.Code)
	}
	if w := doJSON(r, http.MethodPost, "/bookings", "", bookBody(created.ID, pet.ID, tomorrow10)); w.Code != http.StatusBadRequest {
		t.Errorf("booking an inactive service: want 400, got %d", w.Code)
	}
	if list := decode[struct{ Services []models.Service }](t, doJSON(r, http.MethodGet, "/admin/services", "", nil)); len(list.Services) != 1 {
		t.Errorf("the shop's own list should include it, got %d", len(list.Services))
	}

	// Switched on with a new price: bookable at that price.
	body["inactive"] = false
	body["price"] = 180000
	if w := doJSON(r, http.MethodPut, "/admin/services/"+created.ID.String(), "", body); w.Code != http.StatusOK {
		t.Fatalf("update: want 200, got %d %s", w.Code, w.Body)
	}
	w = doJSON(r, http.MethodPost, "/bookings", "", bookBody(created.ID, pet.ID, tomorrow10))
	if w.Code != http.StatusCreated {
		t.Fatalf("booking after switching on: want 201, got %d %s", w.Code, w.Body)
	}
	if b := decode[struct{ Booking models.Booking }](t, w).Booking; b.Price != 180000 {
		t.Errorf("booking price %d, want the new 180000", b.Price)
	}

	bad := []map[string]any{
		{"kind": "spa", "name": "x", "price": 1, "durationMinutes": 30, "capacity": 1},
		{"kind": "vet", "name": "   ", "price": 1, "durationMinutes": 30, "capacity": 1},
		{"kind": "vet", "name": "x", "price": 1, "durationMinutes": 30, "capacity": 0},
		{"kind": "vet", "name": "x", "price": -1, "durationMinutes": 30, "capacity": 1},
		{"kind": "vet", "name": "x", "price": 1, "durationMinutes": 30, "capacity": 1, "petCategory": "hamster"},
	}
	for i, b := range bad {
		if w := doJSON(r, http.MethodPost, "/admin/services", "", b); w.Code != http.StatusBadRequest {
			t.Errorf("bad service %d: want 400, got %d", i, w.Code)
		}
	}
	if w := doJSON(r, http.MethodPut, "/admin/services/"+uuid.NewString(), "", body); w.Code != http.StatusNotFound {
		t.Errorf("updating a missing service: want 404, got %d", w.Code)
	}
}

func TestPartnerSummaryCountsToday(t *testing.T) {
	db := requireDB(t)
	user := makeUser(t, db, "pet@example.test", models.RoleCustomer)
	makeUser(t, db, "boss@example.test", models.RoleAdmin)
	pet := makePet(t, db, user.ID, models.PetCat)
	service := makeService(t, db, 5, "")
	off := makeService(t, db, 5, "")
	db.Model(&off).Update("inactive", true)

	today10 := time.Date(2026, 12, 14, 10, 0, 0, 0, jakarta)
	paid := time.Date(2026, 12, 14, 7, 30, 0, 0, jakarta)
	yesterday := today10.AddDate(0, 0, -1)
	makeBooking(t, db, user, pet, service, today10, models.BookingConfirmed, &paid)
	makeBooking(t, db, user, pet, service, today10.Add(time.Hour), models.BookingConfirmed, nil)
	makeBooking(t, db, user, pet, service, today10.Add(2*time.Hour), models.BookingCancelled, nil)
	makeBooking(t, db, user, pet, service, yesterday, models.BookingInProgress, nil) // hotel stay
	makeBooking(t, db, user, pet, service, today10.AddDate(0, 0, 1), models.BookingConfirmed, nil)

	order := makeOrder(t, db, user.ID, models.StatusPaid, 120000, nil)
	db.Model(&order).Update("paid_at", paid)
	old := makeOrder(t, db, user.ID, models.StatusShipped, 50000, nil)
	db.Model(&old).Update("paid_at", yesterday)
	makeProduct(t, db, "Pasir Hampir Habis", 30000, 2)
	makeProduct(t, db, "Pakan Banyak", 30000, 40)

	w := doJSON(partnerRouter(db, user.ID), http.MethodGet, "/admin/summary", "", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("summary: want 200, got %d %s", w.Code, w.Body)
	}
	got := decode[struct {
		Date             string
		BookingsToday    int64
		BookingsWaiting  int64
		BookingsInShop   int64
		BookingsReady    int64
		OrdersToShip     int64
		OnlineRevenue    int64
		LowStock         []summaryProduct
		CustomersTotal   int64
		ServicesInactive int64
	}](t, w)
	if got.Date != "2026-12-14" || got.BookingsToday != 2 || got.BookingsWaiting != 2 || got.BookingsInShop != 1 ||
		got.BookingsReady != 0 || got.OrdersToShip != 1 || got.CustomersTotal != 1 || got.ServicesInactive != 1 {
		t.Errorf("summary counts: %+v", got)
	}
	if got.OnlineRevenue != 120000+service.Price {
		t.Errorf("online revenue %d, want today's paid order and booking only", got.OnlineRevenue)
	}
	if len(got.LowStock) != 1 || got.LowStock[0].Name != "Pasir Hampir Habis" {
		t.Errorf("low stock: %+v", got.LowStock)
	}
}

func TestAdminBookingsFilterByDay(t *testing.T) {
	db := requireDB(t)
	user := makeUser(t, db, "pet@example.test", models.RoleCustomer)
	pet := makePet(t, db, user.ID, models.PetCat)
	service := makeService(t, db, 5, "")
	// 23.00 WIB on the 14th is the 14th in Jakarta, though the 14th's 16.00 UTC.
	late := time.Date(2026, 12, 14, 23, 0, 0, 0, jakarta)
	makeBooking(t, db, user, pet, service, late, models.BookingConfirmed, nil)
	makeBooking(t, db, user, pet, service, tomorrow10, models.BookingConfirmed, nil)
	r := partnerRouter(db, user.ID)

	list := decode[struct{ Bookings []models.Booking }](t, doJSON(r, http.MethodGet, "/admin/bookings?date=2026-12-14", "", nil))
	if len(list.Bookings) != 1 || !list.Bookings[0].StartsAt.Equal(late) {
		t.Errorf("14 Dec: %+v", list.Bookings)
	}
	if w := doJSON(r, http.MethodGet, "/admin/bookings?date=14-12-2026", "", nil); w.Code != http.StatusBadRequest {
		t.Errorf("bad date: want 400, got %d", w.Code)
	}
}

func TestPartnerCustomerList(t *testing.T) {
	db := requireDB(t)
	ana := makeUser(t, db, "ana@example.test", models.RoleCustomer)
	db.Model(&ana).Update("phone", "+62811000")
	makeUser(t, db, "budi@example.test", models.RoleCustomer)
	makeUser(t, db, "boss@example.test", models.RoleAdmin)
	mochi := makePet(t, db, ana.ID, models.PetCat)
	service := makeService(t, db, 5, "")

	records := []models.HealthRecord{
		{PetID: mochi.ID, Kind: "vaccine", Name: "F3", GivenOn: "2025-01-10", NextDueOn: "2026-01-10"},
		{PetID: mochi.ID, Kind: "vaccine", Name: "F3", GivenOn: "2024-01-10", NextDueOn: "2025-01-10"},
		{PetID: mochi.ID, Kind: "flea", Name: "Tetes kutu", GivenOn: "2026-12-01", NextDueOn: "2026-12-31"},
	}
	if err := db.Create(&records).Error; err != nil {
		t.Fatal(err)
	}
	visit := time.Date(2026, 12, 1, 10, 0, 0, 0, jakarta)
	makeBooking(t, db, ana, mochi, service, visit, models.BookingCompleted, nil)
	makeBooking(t, db, ana, mochi, service, tomorrow10, models.BookingConfirmed, nil)
	makeBooking(t, db, ana, mochi, service, visit.AddDate(0, 0, 1), models.BookingCancelled, nil)
	makeOrder(t, db, ana.ID, models.StatusCompleted, 100000, nil)
	makeOrder(t, db, ana.ID, models.StatusWaitingForPayment, 999000, nil)

	r := partnerRouter(db, ana.ID)
	type list struct{ Customers []customer }
	all := decode[list](t, doJSON(r, http.MethodGet, "/admin/customers", "", nil))
	if len(all.Customers) != 2 {
		t.Fatalf("want 2 customers and no admin, got %d", len(all.Customers))
	}
	var got customer
	for _, c := range all.Customers {
		if c.ID == ana.ID {
			got = c
		}
	}
	if got.Bookings != 2 || got.Orders != 1 || got.Spent != 100000 || got.LastVisitAt == nil || !got.LastVisitAt.Equal(visit) {
		t.Errorf("history: %+v", got)
	}
	if len(got.Pets) != 1 || got.Pets[0].VaccineStatus != VaccineExpired || got.Pets[0].NextDueOn != "2026-01-10" {
		t.Errorf("pets: %+v", got.Pets)
	}

	for q, want := range map[string]int{"ana": 1, "811": 1, "BUDI": 1, "%": 0, "nobody": 0} {
		res := decode[list](t, doJSON(r, http.MethodGet, "/admin/customers?q="+url.QueryEscape(q), "", nil))
		if len(res.Customers) != want {
			t.Errorf("q=%q: want %d, got %d", q, want, len(res.Customers))
		}
	}
}
