package handlers

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

func passportRouter(db *gorm.DB, users map[string]uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := &PetHandler{DB: db}
	r := gin.New()
	auth := func(c *gin.Context) { c.Set("userID", users[c.Request.Header.Get("X-Test-User")]) }
	r.GET("/pets/:id/passport", auth, h.Passport)
	r.GET("/passport/upcoming", auth, h.Upcoming)
	r.PUT("/pets/:id", auth, h.Update)
	r.PUT("/pets/:id/health", auth, h.UpdateHealth)
	r.POST("/pets/:id/records", auth, h.AddRecord)
	r.DELETE("/pets/:id/records/:recordId", auth, h.DeleteRecord)
	return r
}

func day(offset int) string {
	return time.Now().In(jakarta).AddDate(0, 0, offset).Format(dayLayout)
}

func TestPassportRecordsAndHealth(t *testing.T) {
	db := requireDB(t)
	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	other := makeUser(t, db, "other@example.test", models.RoleCustomer)
	pet := makePet(t, db, owner.ID, models.PetCat)
	r := passportRouter(db, map[string]uuid.UUID{"owner": owner.ID, "other": other.ID})
	base := "/pets/" + pet.ID.String()

	record := map[string]any{"kind": "vaccine", "name": "Tricat", "givenOn": day(-30), "nextDueOn": day(335)}
	if w := doJSON(r, http.MethodPost, base+"/records", "owner", record); w.Code != http.StatusCreated {
		t.Fatalf("add record: %d %s", w.Code, w.Body)
	}

	bad := []map[string]any{
		{"kind": "vaccine", "name": "Tricat", "givenOn": day(3)},                        // in the future
		{"kind": "vaccine", "name": "Tricat", "givenOn": day(-3), "nextDueOn": day(-5)}, // due before given
		{"kind": "vaccine", "name": "Tricat", "givenOn": "14/12/2026"},                  // wrong format
		{"kind": "surgery", "name": "X", "givenOn": day(-1)},                            // unknown kind
	}
	for i, body := range bad {
		if w := doJSON(r, http.MethodPost, base+"/records", "owner", body); w.Code != http.StatusBadRequest {
			t.Errorf("bad record %d: got %d, want 400", i, w.Code)
		}
	}

	// Someone else's pet is not found, for reads and writes alike.
	if w := doJSON(r, http.MethodGet, base+"/passport", "other", nil); w.Code != http.StatusNotFound {
		t.Errorf("other user's passport: got %d, want 404", w.Code)
	}
	if w := doJSON(r, http.MethodPost, base+"/records", "other", record); w.Code != http.StatusNotFound {
		t.Errorf("other user's record: got %d, want 404", w.Code)
	}

	if w := doJSON(r, http.MethodPut, base+"/health", "owner", map[string]any{"weightKg": 4.25, "allergies": "Ayam"}); w.Code != http.StatusOK {
		t.Fatalf("health: %d %s", w.Code, w.Body)
	}
	// Editing the profile must not wipe the health fields.
	if w := doJSON(r, http.MethodPut, base, "owner", map[string]any{"name": "Mochi", "petType": "cat"}); w.Code != http.StatusOK {
		t.Fatalf("profile edit: %d %s", w.Code, w.Body)
	}

	w := doJSON(r, http.MethodGet, base+"/passport", "owner", nil)
	var got struct {
		Pet     models.Pet            `json:"pet"`
		Records []models.HealthRecord `json:"records"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || w.Code != http.StatusOK {
		t.Fatalf("passport: %d %v", w.Code, err)
	}
	if got.Pet.WeightKg != 4.25 || got.Pet.Allergies != "Ayam" {
		t.Errorf("health profile = %v / %q, want 4.25 / Ayam", got.Pet.WeightKg, got.Pet.Allergies)
	}
	if len(got.Records) != 1 {
		t.Fatalf("records = %d, want 1", len(got.Records))
	}

	recordPath := base + "/records/" + got.Records[0].ID.String()
	if w := doJSON(r, http.MethodDelete, recordPath, "other", nil); w.Code != http.StatusNotFound {
		t.Errorf("other user's delete: got %d, want 404", w.Code)
	}
	if w := doJSON(r, http.MethodDelete, recordPath, "owner", nil); w.Code != http.StatusOK {
		t.Errorf("delete: got %d", w.Code)
	}
	if w := doJSON(r, http.MethodDelete, recordPath, "owner", nil); w.Code != http.StatusNotFound {
		t.Errorf("second delete: got %d, want 404", w.Code)
	}
}

// The booking list carries each pet's vaccine status on the booking day.
func TestBookingsCarryVaccineStatus(t *testing.T) {
	db := requireDB(t)
	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	service := makeService(t, db, 2, "")
	none := makePet(t, db, owner.ID, models.PetCat)
	active := makePet(t, db, owner.ID, models.PetCat)
	expired := makePet(t, db, owner.ID, models.PetCat)

	records := []models.HealthRecord{
		{PetID: active.ID, Kind: "vaccine", Name: "Tricat", GivenOn: "2026-06-01", NextDueOn: "2027-06-01"},
		// An old dose that ran out must not outrank the newer one.
		{PetID: active.ID, Kind: "vaccine", Name: "Tricat", GivenOn: "2025-06-01", NextDueOn: "2026-06-01"},
		{PetID: expired.ID, Kind: "vaccine", Name: "Tricat", GivenOn: "2025-12-01", NextDueOn: "2026-12-10"},
		// Flea treatment is not a vaccine.
		{PetID: none.ID, Kind: "flea", Name: "Drontal", GivenOn: "2026-12-01"},
	}
	for i := range records {
		if err := db.Create(&records[i]).Error; err != nil {
			t.Fatal(err)
		}
	}
	for _, p := range []models.Pet{none, active, expired} {
		b := models.Booking{UserID: owner.ID, PetID: p.ID, ServiceID: service.ID, StartsAt: tomorrow10, Price: 1}
		if err := db.Create(&b).Error; err != nil {
			t.Fatal(err)
		}
	}

	r := bookingRouter(db, func(*http.Request) uuid.UUID { return owner.ID })
	w := doJSON(r, http.MethodGet, "/bookings", "", nil)
	var got struct {
		Bookings []models.Booking `json:"bookings"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || w.Code != http.StatusOK {
		t.Fatalf("list: %d %v", w.Code, err)
	}
	want := map[uuid.UUID]string{none.ID: VaccineNone, active.ID: VaccineActive, expired.ID: VaccineExpired}
	for _, b := range got.Bookings {
		if b.VaccineStatus != want[b.PetID] {
			t.Errorf("pet %s: vaccine status %q, want %q", b.PetID, b.VaccineStatus, want[b.PetID])
		}
	}
}

func TestUpcomingDosesForHome(t *testing.T) {
	db := requireDB(t)
	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	other := makeUser(t, db, "other@example.test", models.RoleCustomer)
	mochi := makePet(t, db, owner.ID, models.PetCat)
	rex := makePet(t, db, owner.ID, models.PetDog)
	db.Model(&rex).Update("name", "Rex")
	stranger := makePet(t, db, other.ID, models.PetCat)
	records := []models.HealthRecord{
		// An older vaccine whose due day has been replaced by the newer dose.
		{PetID: mochi.ID, Kind: "vaccine", Name: "F3 lama", GivenOn: day(-400), NextDueOn: day(-35)},
		{PetID: mochi.ID, Kind: "vaccine", Name: "F3", GivenOn: day(-30), NextDueOn: day(335)},
		{PetID: mochi.ID, Kind: "flea", Name: "Tetes kutu", GivenOn: day(-25), NextDueOn: day(5)},
		{PetID: rex.ID, Kind: "deworm", Name: "Obat cacing", GivenOn: day(-100), NextDueOn: day(-10)},
		{PetID: rex.ID, Kind: "vaccine", Name: "Rabies", GivenOn: day(-10)}, // no next dose planned
		{PetID: stranger.ID, Kind: "vaccine", Name: "Bukan punyamu", GivenOn: day(-5), NextDueOn: day(1)},
	}
	if err := db.Create(&records).Error; err != nil {
		t.Fatal(err)
	}
	r := passportRouter(db, map[string]uuid.UUID{"owner": owner.ID, "nobody": uuid.New()})

	w := doJSON(r, http.MethodGet, "/passport/upcoming", "owner", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("upcoming: %d %s", w.Code, w.Body)
	}
	var got struct{ Upcoming []upcomingDose }
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	want := []string{"Rex/Obat cacing/" + day(-10), "Mochi/Tetes kutu/" + day(5), "Mochi/F3/" + day(335)}
	if len(got.Upcoming) != len(want) {
		t.Fatalf("want %d doses, got %+v", len(want), got.Upcoming)
	}
	for i, d := range got.Upcoming {
		if s := d.PetName + "/" + d.Name + "/" + d.NextDueOn; s != want[i] {
			t.Errorf("dose %d: got %s, want %s", i, s, want[i])
		}
	}

	w = doJSON(r, http.MethodGet, "/passport/upcoming", "nobody", nil)
	if w.Code != http.StatusOK || w.Body.String() != `{"upcoming":[]}` {
		t.Errorf("no pets: %d %s", w.Code, w.Body)
	}
}
