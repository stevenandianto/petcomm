package handlers

import (
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/database"
	"github.com/stevenandianto/petcomm/backend/internal/middleware"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// shopsRouter wires the partner dashboard with the real RequireStaff check; the
// X-Test-User header picks who is calling.
func shopsRouter(db *gorm.DB, users map[string]uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	clock := func() time.Time { return bookingNow }
	p := &PartnerHandler{DB: db, Now: clock}
	b := &BookingHandler{DB: db, Now: clock}
	auth := middleware.NewAuth("test-secret")
	r := gin.New()
	who := func(c *gin.Context) {
		if id, ok := users[c.GetHeader("X-Test-User")]; ok {
			c.Set("userID", id)
		}
	}
	r.GET("/services", b.ListServices)
	admin := r.Group("/admin", who, auth.RequireAdmin(db))
	admin.GET("/partners", p.ListPartners)
	admin.POST("/partners", p.CreatePartner)
	admin.PUT("/partners/:id", p.UpdatePartner)
	admin.POST("/partners/:id/staff", p.AddStaff)
	admin.DELETE("/partners/:id/staff/:userId", p.RemoveStaff)
	staff := r.Group("/admin", who, auth.RequireStaff(db))
	staff.GET("/bookings", b.AdminList)
	staff.POST("/bookings/:id/advance", b.Advance)
	staff.POST("/bookings/:id/cancel", b.AdminCancel)
	staff.GET("/summary", p.Summary)
	staff.GET("/services", p.ListServices)
	staff.POST("/services", p.CreateService)
	staff.PUT("/services/:id", p.UpdateService)
	staff.GET("/customers", p.Customers)
	return r
}

func TestPartnerShopsAndStaffScope(t *testing.T) {
	db := requireDB(t)
	admin := makeUser(t, db, "admin@example.test", models.RoleAdmin)
	users := map[string]uuid.UUID{"admin": admin.ID}
	r := shopsRouter(db, users)

	// The admin adds a second shop and a staff login for it.
	w := doJSON(r, http.MethodPost, "/admin/partners", "admin",
		map[string]any{"name": " Paw Spa ", "city": "Bandung"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create partner: %d %s", w.Code, w.Body)
	}
	pawSpa := decode[struct{ Partner models.Partner }](t, w).Partner
	if pawSpa.Name != "Paw Spa" {
		t.Errorf("name not trimmed: %q", pawSpa.Name)
	}
	staffBody := map[string]any{"name": "Rina", "email": "rina@pawspa.test", "password": "rahasia123"}
	w = doJSON(r, http.MethodPost, "/admin/partners/"+pawSpa.ID.String()+"/staff", "admin", staffBody)
	if w.Code != http.StatusCreated {
		t.Fatalf("add staff: %d %s", w.Code, w.Body)
	}
	if w = doJSON(r, http.MethodPost, "/admin/partners/"+pawSpa.ID.String()+"/staff", "admin", staffBody); w.Code != http.StatusConflict {
		t.Errorf("same email twice: want 409, got %d", w.Code)
	}
	var rina models.User
	db.First(&rina, "email = ?", "rina@pawspa.test")
	if rina.Role != models.RolePartner || rina.PartnerID == nil || *rina.PartnerID != pawSpa.ID {
		t.Fatalf("staff login %+v: want partner role at Paw Spa", rina)
	}
	users["rina"] = rina.ID

	// One service and one booking at each shop.
	home := makeService(t, db, 2, "")
	w = doJSON(r, http.MethodPost, "/admin/services", "admin", map[string]any{"kind": "grooming", "name": "Spa Anjing",
		"price": 150000, "durationMinutes": 60, "capacity": 2, "partnerId": pawSpa.ID})
	if w.Code != http.StatusCreated {
		t.Fatalf("admin service at Paw Spa: %d %s", w.Code, w.Body)
	}
	spa := decode[struct{ Service models.Service }](t, w).Service
	ana := makeUser(t, db, "ana@example.test", models.RoleCustomer)
	budi := makeUser(t, db, "budi@example.test", models.RoleCustomer)
	at := bookingNow.Add(3 * time.Hour)
	homeBooking := makeBooking(t, db, ana, makePet(t, db, ana.ID, models.PetCat), home, at, models.BookingConfirmed, nil)
	spaBooking := makeBooking(t, db, budi, makePet(t, db, budi.ID, models.PetDog), spa, at, models.BookingConfirmed, nil)

	// Customers see which shop offers what, and can narrow to one shop.
	all := decode[struct{ Services []models.Service }](t, doJSON(r, http.MethodGet, "/services", "", nil)).Services
	if len(all) != 2 || all[0].Partner == nil {
		t.Fatalf("public services %+v: want both, with their shop", all)
	}
	only := decode[struct{ Services []models.Service }](t,
		doJSON(r, http.MethodGet, "/services?partnerId="+pawSpa.ID.String(), "", nil)).Services
	if len(only) != 1 || only[0].ID != spa.ID || only[0].Partner.Name != "Paw Spa" {
		t.Fatalf("Paw Spa services %+v", only)
	}

	// Staff see and move only their own shop's bookings.
	bookings := decode[struct{ Bookings []models.Booking }](t, doJSON(r, http.MethodGet, "/admin/bookings", "rina", nil)).Bookings
	if len(bookings) != 1 || bookings[0].ID != spaBooking.ID {
		t.Fatalf("staff bookings %+v: want only Paw Spa's", bookings)
	}
	if w = doJSON(r, http.MethodPost, "/admin/bookings/"+homeBooking.ID.String()+"/advance", "rina", nil); w.Code != http.StatusNotFound {
		t.Errorf("advance another shop's booking: want 404, got %d", w.Code)
	}
	if w = doJSON(r, http.MethodPost, "/admin/bookings/"+homeBooking.ID.String()+"/cancel", "rina", nil); w.Code != http.StatusConflict {
		t.Errorf("cancel another shop's booking: want 409, got %d", w.Code)
	}
	if w = doJSON(r, http.MethodPost, "/admin/bookings/"+spaBooking.ID.String()+"/advance", "rina", nil); w.Code != http.StatusOK {
		t.Errorf("advance own booking: %d %s", w.Code, w.Body)
	}
	if all := decode[struct{ Bookings []models.Booking }](t, doJSON(r, http.MethodGet, "/admin/bookings", "admin", nil)).Bookings; len(all) != 2 {
		t.Errorf("admin sees %d bookings, want 2", len(all))
	}

	// Staff manage only their own services; a new one always lands at their shop.
	services := decode[struct{ Services []models.Service }](t, doJSON(r, http.MethodGet, "/admin/services", "rina", nil)).Services
	if len(services) != 1 || services[0].ID != spa.ID {
		t.Fatalf("staff services %+v", services)
	}
	w = doJSON(r, http.MethodPost, "/admin/services", "rina", map[string]any{"kind": "vet", "name": "Cek Umum",
		"price": 90000, "durationMinutes": 30, "capacity": 1, "partnerId": home.PartnerID})
	if w.Code != http.StatusCreated || decode[struct{ Service models.Service }](t, w).Service.PartnerID != pawSpa.ID {
		t.Errorf("staff create: %d %s, want it at Paw Spa", w.Code, w.Body)
	}
	if w = doJSON(r, http.MethodPut, "/admin/services/"+home.ID.String(), "rina", map[string]any{"kind": "grooming",
		"name": "Diambil alih", "price": 1, "durationMinutes": 60, "capacity": 1}); w.Code != http.StatusNotFound {
		t.Errorf("edit another shop's service: want 404, got %d", w.Code)
	}

	// Customers and today's summary are limited to the shop too.
	customers := decode[struct{ Customers []customer }](t, doJSON(r, http.MethodGet, "/admin/customers", "rina", nil)).Customers
	if len(customers) != 1 || customers[0].ID != budi.ID || customers[0].Bookings != 1 {
		t.Fatalf("staff customers %+v: want only Budi", customers)
	}
	summary := decode[struct {
		BookingsToday, CustomersTotal, OrdersToShip int64
	}](t, doJSON(r, http.MethodGet, "/admin/summary", "rina", nil))
	if summary.BookingsToday != 1 || summary.CustomersTotal != 1 || summary.OrdersToShip != 0 {
		t.Errorf("staff summary %+v", summary)
	}

	// Shop admin pages stay the admin's.
	if w = doJSON(r, http.MethodGet, "/admin/partners", "rina", nil); w.Code != http.StatusForbidden {
		t.Errorf("staff listing partners: want 403, got %d", w.Code)
	}
	if w = doJSON(r, http.MethodGet, "/admin/bookings", "nobody", nil); w.Code != http.StatusUnauthorized {
		t.Errorf("no login: want 401, got %d", w.Code)
	}
	users["ana"] = ana.ID
	if w = doJSON(r, http.MethodGet, "/admin/bookings", "ana", nil); w.Code != http.StatusForbidden {
		t.Errorf("customer on the dashboard: want 403, got %d", w.Code)
	}

	partners := decode[struct{ Partners []partnerRow }](t, doJSON(r, http.MethodGet, "/admin/partners", "admin", nil)).Partners
	if len(partners) != 2 {
		t.Fatalf("partners %+v", partners)
	}
	for _, p := range partners {
		if p.ID == pawSpa.ID && (len(p.Staff) != 1 || p.Services != 2) {
			t.Errorf("Paw Spa row %+v: want 1 staff and 2 services", p)
		}
	}

	// Removing a staff login takes effect on the next request.
	if w = doJSON(r, http.MethodDelete, "/admin/partners/"+pawSpa.ID.String()+"/staff/"+rina.ID.String(), "admin", nil); w.Code != http.StatusOK {
		t.Fatalf("remove staff: %d %s", w.Code, w.Body)
	}
	if w = doJSON(r, http.MethodGet, "/admin/bookings", "rina", nil); w.Code != http.StatusForbidden {
		t.Errorf("removed staff: want 403, got %d", w.Code)
	}
}

// Services made before there were partners move to the original shop.
func TestServicesWithoutShopJoinDefaultPartner(t *testing.T) {
	db := requireDB(t)
	if err := db.Exec(`ALTER TABLE services ALTER COLUMN partner_id DROP NOT NULL`).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`INSERT INTO services (id, kind, name, price, duration_minutes, capacity)
		VALUES (gen_random_uuid(), 'grooming', 'Lama', 1000, 60, 1)`).Error; err != nil {
		t.Fatal(err)
	}
	if err := database.AutoMigrate(db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	var s models.Service
	db.Preload("Partner").First(&s, "name = ?", "Lama")
	if s.Partner == nil || s.Partner.Name != database.DefaultPartnerName {
		t.Fatalf("old service %+v: want it at %s", s, database.DefaultPartnerName)
	}
	var nullable string
	db.Raw(`SELECT is_nullable FROM information_schema.columns WHERE table_name = 'services' AND column_name = 'partner_id'`).Scan(&nullable)
	if nullable != "NO" {
		t.Errorf("partner_id nullable = %s after migrate, want NO", nullable)
	}
}
