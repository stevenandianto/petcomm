package handlers

import (
	"net/http"
	"sort"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// Pet Passport (PRD Menu 3): a health profile per pet (weight, allergies) and a list
// of vaccine, flea and deworming records with the next due day.

const dayLayout = "2006-01-02"

// validDay accepts a calendar day no later than a year from now. Far-future and
// malformed dates are typos, not plans.
func validDay(value string, now time.Time) bool {
	day, err := time.ParseInLocation(dayLayout, value, jakarta)
	if err != nil {
		return false
	}
	return !day.After(now.In(jakarta).AddDate(2, 0, 0))
}

// Passport returns the pet with its records, newest dose first.
func (h *PetHandler) Passport(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}
	var records []models.HealthRecord
	if err := h.DB.Where("pet_id = ?", pet.ID).
		Order("given_on desc, created_at desc").Find(&records).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pet Passport gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"pet": pet, "records": records})
}

type healthReq struct {
	WeightKg  float64 `json:"weightKg" binding:"gte=0,lte=200"`
	Allergies string  `json:"allergies" binding:"max=300"`
}

// UpdateHealth sets the passport's health profile.
func (h *PetHandler) UpdateHealth(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}
	var req healthReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	if err := h.DB.Model(&pet).Updates(map[string]any{
		"weight_kg": req.WeightKg,
		"allergies": req.Allergies,
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Data kesehatan gagal disimpan."})
		return
	}
	pet.WeightKg, pet.Allergies = req.WeightKg, req.Allergies
	c.JSON(http.StatusOK, gin.H{"pet": pet})
}

type recordReq struct {
	Kind      string `json:"kind" binding:"required,oneof=vaccine flea deworm"`
	Name      string `json:"name" binding:"required,max=80"`
	GivenOn   string `json:"givenOn" binding:"required"`
	NextDueOn string `json:"nextDueOn"`
	Note      string `json:"note" binding:"max=300"`
}

// AddRecord adds a vaccine, flea or deworming dose.
func (h *PetHandler) AddRecord(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}
	var req recordReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	now := time.Now()
	if !validDay(req.GivenOn, now) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal pemberian tidak valid."})
		return
	}
	if req.GivenOn > now.In(jakarta).Format(dayLayout) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal pemberian nggak boleh di masa depan."})
		return
	}
	if req.NextDueOn != "" && (!validDay(req.NextDueOn, now) || req.NextDueOn <= req.GivenOn) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jadwal berikutnya harus setelah tanggal pemberian."})
		return
	}
	record := models.HealthRecord{
		PetID:     pet.ID,
		Kind:      req.Kind,
		Name:      req.Name,
		GivenOn:   req.GivenOn,
		NextDueOn: req.NextDueOn,
		Note:      req.Note,
	}
	if err := h.DB.Create(&record).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Catatan gagal disimpan."})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"record": record})
}

// DeleteRecord removes one record from the caller's own pet.
func (h *PetHandler) DeleteRecord(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	pet, ok := h.ownedPet(c, userID)
	if !ok {
		return
	}
	recordID, err := uuid.Parse(c.Param("recordId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID catatan tidak valid."})
		return
	}
	result := h.DB.Where("id = ? AND pet_id = ?", recordID, pet.ID).Delete(&models.HealthRecord{})
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Catatan gagal dihapus."})
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Catatan tidak ditemukan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// latestDoses keeps the newest record of each kind per pet: that dose's next due day
// is the one that counts. Records must come newest first.
func latestDoses(records []models.HealthRecord) []models.HealthRecord {
	seen := map[[2]string]bool{}
	out := make([]models.HealthRecord, 0, len(records))
	for _, r := range records {
		key := [2]string{r.PetID.String(), r.Kind}
		if !seen[key] {
			seen[key] = true
			out = append(out, r)
		}
	}
	return out
}

type upcomingDose struct {
	PetID     uuid.UUID `json:"petId"`
	PetName   string    `json:"petName"`
	Kind      string    `json:"kind"`
	Name      string    `json:"name"`
	NextDueOn string    `json:"nextDueOn"`
}

// Upcoming lists the next planned dose of each kind for each of the caller's pets,
// soonest first, overdue ones included (PRD Home: "Jadwal Vaksin Berikutnya").
func (h *PetHandler) Upcoming(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	var pets []models.Pet
	var records []models.HealthRecord
	if err := h.DB.Where("user_id = ?", userID).Find(&pets).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Jadwal gagal dimuat."})
		return
	}
	names := map[uuid.UUID]string{}
	ids := make([]uuid.UUID, 0, len(pets))
	for _, p := range pets {
		names[p.ID] = p.Name
		ids = append(ids, p.ID)
	}
	upcoming := []upcomingDose{}
	if len(ids) > 0 {
		if err := h.DB.Where("pet_id IN ?", ids).
			Order("given_on desc, created_at desc").Find(&records).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Jadwal gagal dimuat."})
			return
		}
	}
	for _, r := range latestDoses(records) {
		if r.NextDueOn != "" {
			upcoming = append(upcoming, upcomingDose{r.PetID, names[r.PetID], r.Kind, r.Name, r.NextDueOn})
		}
	}
	sort.SliceStable(upcoming, func(i, j int) bool { return upcoming[i].NextDueOn < upcoming[j].NextDueOn })
	c.JSON(http.StatusOK, gin.H{"upcoming": upcoming})
}

// Vaccine status attached to a booking (PRD: Passport → Services cross-link).
const (
	VaccineNone    = "none"    // no vaccine in the passport
	VaccineActive  = "active"  // latest vaccine still valid on the booking day, or no expiry set
	VaccineExpired = "expired" // the next dose was due before the booking day
)

// attachVaccineStatus fills VaccineStatus on each booking from its pet's passport, in
// one query for the whole list.
func attachVaccineStatus(db *gorm.DB, bookings []models.Booking) error {
	if len(bookings) == 0 {
		return nil
	}
	petIDs := make([]uuid.UUID, 0, len(bookings))
	for _, b := range bookings {
		petIDs = append(petIDs, b.PetID)
	}
	var records []models.HealthRecord
	if err := db.Where("pet_id IN ? AND kind = ?", petIDs, "vaccine").
		Order("given_on desc").Find(&records).Error; err != nil {
		return err
	}
	// The latest dose per pet decides; records are newest first.
	latest := map[uuid.UUID]models.HealthRecord{}
	for _, r := range records {
		if _, seen := latest[r.PetID]; !seen {
			latest[r.PetID] = r
		}
	}
	for i := range bookings {
		bookings[i].VaccineStatus = vaccineStatus(latest[bookings[i].PetID], bookings[i].StartsAt)
	}
	return nil
}

func vaccineStatus(latest models.HealthRecord, startsAt time.Time) string {
	switch {
	case latest.ID == uuid.Nil:
		return VaccineNone
	case latest.NextDueOn != "" && latest.NextDueOn < startsAt.In(jakarta).Format(dayLayout):
		return VaccineExpired
	default:
		return VaccineActive
	}
}
