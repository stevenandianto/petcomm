package handlers

import (
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

// Booking slots (PRD Flow 3). One shop, hourly slots from 09.00 to 16.00 Jakarta
// time, bookable up to 30 days ahead. A fixed zone rather than LoadLocation: the
// container image may not ship tzdata, and Jakarta has no daylight saving.
var jakarta = time.FixedZone("WIB", 7*60*60)

const (
	firstSlotHour    = 9
	lastSlotHour     = 16
	bookingDaysAhead = 30
)

type BookingHandler struct {
	DB *gorm.DB
	// Payments may be nil when no gateway key is configured; Pay then answers 503.
	Payments *services.PaymentService
	// FinishURL is where Midtrans returns the customer after paying.
	FinishURL string
	// Now is swappable so tests can pin the clock; nil means time.Now.
	Now func() time.Time
}

func (h *BookingHandler) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

var (
	errServiceNotFound = errors.New("service not found")
	errPetNotFound     = errors.New("pet not found")
	errPetMismatch     = errors.New("service does not take this pet type")
	errSlotFull        = errors.New("slot full")
	errPetDoubleBooked = errors.New("pet already booked at this time")
)

// validSlot reports whether t is a slot start a customer may book right now.
func (h *BookingHandler) validSlot(t time.Time) bool {
	local := t.In(jakarta)
	if local.Minute() != 0 || local.Second() != 0 || local.Nanosecond() != 0 {
		return false
	}
	if local.Hour() < firstSlotHour || local.Hour() > lastSlotHour {
		return false
	}
	now := h.now()
	return t.After(now) && t.Before(now.AddDate(0, 0, bookingDaysAhead+1))
}

// staffPartner is the shop a partner staff login is limited to. ok is false for the
// platform admin, who sees every shop. Set by middleware.RequireStaff.
func staffPartner(c *gin.Context) (uuid.UUID, bool) {
	v, ok := c.Get("partnerID")
	if !ok {
		return uuid.Nil, false
	}
	id, ok := v.(uuid.UUID)
	return id, ok
}

// servicesOf is the ids of one shop's services, for "service_id IN (?)".
func servicesOf(db *gorm.DB, partnerID uuid.UUID) *gorm.DB {
	return db.Model(&models.Service{}).Select("id").Where("partner_id = ?", partnerID)
}

// ListServices is public: what can be booked, at which shop and for how much.
// ?partnerId= narrows it to one shop.
func (h *BookingHandler) ListServices(c *gin.Context) {
	query := h.DB.Preload("Partner").Where("NOT inactive").Order("kind, price")
	if kind := c.Query("kind"); kind != "" {
		query = query.Where("kind = ?", kind)
	}
	if p := c.Query("partnerId"); p != "" {
		id, err := uuid.Parse(p)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "ID toko tidak valid."})
			return
		}
		query = query.Where("partner_id = ?", id)
	}
	var services []models.Service
	if err := query.Find(&services).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Layanan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"services": services})
}

type slot struct {
	StartsAt  time.Time `json:"startsAt"`
	Available int       `json:"available"`
}

// Slots lists one day's slots for a service with how many places are left. Past
// slots are left out, so a day that is over comes back empty.
func (h *BookingHandler) Slots(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID layanan tidak valid."})
		return
	}
	day, err := time.ParseInLocation("2006-01-02", c.Query("date"), jakarta)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal tidak valid."})
		return
	}

	var service models.Service
	if err := h.DB.First(&service, "id = ? AND NOT inactive", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Layanan tidak ditemukan."})
		return
	}

	var rows []struct {
		StartsAt time.Time
		Taken    int
	}
	if err := h.DB.Model(&models.Booking{}).
		Select("starts_at, count(*) AS taken").
		Where("service_id = ? AND status <> ? AND starts_at >= ? AND starts_at < ?",
			id, models.BookingCancelled, day, day.AddDate(0, 0, 1)).
		Group("starts_at").Scan(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Jadwal gagal dimuat."})
		return
	}
	taken := map[int64]int{}
	for _, r := range rows {
		taken[r.StartsAt.Unix()] = r.Taken
	}

	slots := []slot{}
	for hour := firstSlotHour; hour <= lastSlotHour; hour++ {
		start := day.Add(time.Duration(hour) * time.Hour)
		if !h.validSlot(start) {
			continue
		}
		left := service.Capacity - taken[start.Unix()]
		if left < 0 {
			left = 0
		}
		slots = append(slots, slot{StartsAt: start, Available: left})
	}
	c.JSON(http.StatusOK, gin.H{"slots": slots})
}

type bookingReq struct {
	ServiceID uuid.UUID `json:"serviceId" binding:"required"`
	PetID     uuid.UUID `json:"petId" binding:"required"`
	StartsAt  time.Time `json:"startsAt" binding:"required"`
	Note      string    `json:"note" binding:"max=300"`
}

// Create books a slot. The service row is locked for the transaction so two people
// taking the last place at once cannot both get it, the same way checkout locks
// product rows (PRD §4A).
func (h *BookingHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req bookingReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	if !h.validSlot(req.StartsAt) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jam ini nggak bisa dipesan. Pilih jam lain, ya."})
		return
	}

	var booking models.Booking
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var service models.Service
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&service, "id = ? AND NOT inactive", req.ServiceID).Error; err != nil {
			return errServiceNotFound
		}

		var pet models.Pet
		if err := tx.First(&pet, "id = ? AND user_id = ?", req.PetID, userID).Error; err != nil {
			return errPetNotFound
		}
		if service.PetCategory != "" && string(pet.PetType) != service.PetCategory {
			return errPetMismatch
		}

		var petTaken int64
		if err := tx.Model(&models.Booking{}).
			Where("pet_id = ? AND starts_at = ? AND status <> ?", pet.ID, req.StartsAt, models.BookingCancelled).
			Count(&petTaken).Error; err != nil {
			return err
		}
		if petTaken > 0 {
			return errPetDoubleBooked
		}

		var taken int64
		if err := tx.Model(&models.Booking{}).
			Where("service_id = ? AND starts_at = ? AND status <> ?", service.ID, req.StartsAt, models.BookingCancelled).
			Count(&taken).Error; err != nil {
			return err
		}
		if int(taken) >= service.Capacity {
			return errSlotFull
		}

		booking = models.Booking{
			UserID:    userID,
			PetID:     pet.ID,
			ServiceID: service.ID,
			StartsAt:  req.StartsAt,
			Price:     service.Price,
			Note:      req.Note,
			Status:    models.BookingConfirmed,
		}
		if err := tx.Create(&booking).Error; err != nil {
			return err
		}
		booking.Service = &service
		booking.Pet = &pet
		return nil
	})

	if err == nil {
		var shop models.Partner
		if h.DB.First(&shop, "id = ?", booking.Service.PartnerID).Error == nil {
			booking.Service.Partner = &shop
		}
	}
	switch {
	case err == nil:
		c.JSON(http.StatusCreated, gin.H{"booking": booking})
	case errors.Is(err, errServiceNotFound):
		c.JSON(http.StatusBadRequest, gin.H{"error": "Layanan ini sudah tidak tersedia."})
	case errors.Is(err, errPetNotFound):
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data hewan tidak ditemukan."})
	case errors.Is(err, errPetMismatch):
		c.JSON(http.StatusBadRequest, gin.H{"error": "Layanan ini bukan untuk jenis hewanmu."})
	case errors.Is(err, errPetDoubleBooked):
		c.JSON(http.StatusConflict, gin.H{"error": "Hewan ini udah punya booking di jam yang sama."})
	case errors.Is(err, errSlotFull):
		c.JSON(http.StatusConflict, gin.H{"error": "Jam ini baru aja penuh. Pilih jam lain, ya."})
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dibuat."})
	}
}

func (h *BookingHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	var bookings []models.Booking
	if err := h.DB.Preload("Service.Partner").Preload("Pet").Preload("PickupOrders", "status <> ?", models.StatusCancelled).Preload("PickupOrders.Items").
		Where("user_id = ?", userID).Order("starts_at desc").
		Find(&bookings).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	if err := attachVaccineStatus(h.DB, bookings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	if err := attachPickupProductNames(h.DB, bookings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"bookings": bookings})
}

// Cancel lets the customer drop a booking that has not started. Someone else's
// booking answers 404, like their orders and pets.
func (h *BookingHandler) Cancel(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID booking tidak valid."})
		return
	}

	var booking models.Booking
	if err := h.DB.First(&booking, "id = ? AND user_id = ?", id, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Booking tidak ditemukan."})
		return
	}
	res := h.DB.Model(&models.Booking{}).
		Where("id = ? AND status = ? AND starts_at > ? AND paid_at IS NULL", id, models.BookingConfirmed, h.now()).
		Updates(map[string]interface{}{"status": models.BookingCancelled, "cancelled_at": h.now()})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dibatalkan."})
		return
	}
	if res.RowsAffected == 0 {
		if booking.PaidAt != nil {
			// Refunds go through the shop for now; cancelling here would leave the
			// customer paid for nothing.
			c.JSON(http.StatusConflict, gin.H{"error": "Booking ini sudah dibayar. Hubungi toko untuk membatalkan dan refund."})
			return
		}
		c.JSON(http.StatusConflict, gin.H{"error": "Booking ini udah nggak bisa dibatalkan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// AdminList is the shop's queue, soonest first. Bounded like the admin order list.
// ?date=YYYY-MM-DD narrows it to one Jakarta day. Staff see only their shop's.
func (h *BookingHandler) AdminList(c *gin.Context) {
	query := h.DB.Preload("Service.Partner").Preload("Pet").Preload("PickupOrders", "status <> ?", models.StatusCancelled).Preload("PickupOrders.Items").Order("starts_at asc")
	if shop, ok := staffPartner(c); ok {
		query = query.Where("service_id IN (?)", servicesOf(h.DB, shop))
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if date := c.Query("date"); date != "" {
		day, err := time.ParseInLocation(dayLayout, date, jakarta)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal tidak valid."})
			return
		}
		query = query.Where("starts_at >= ? AND starts_at < ?", day, day.AddDate(0, 0, 1))
	}
	const limit = 200
	var bookings []models.Booking
	if err := query.Limit(limit).Find(&bookings).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	if err := attachVaccineStatus(h.DB, bookings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	if err := attachPickupProductNames(h.DB, bookings); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"bookings": bookings, "limit": limit})
}

// Advance moves a booking one step along BookingNext. The conditional update means
// two staff pressing at once move it one step, not two.
func (h *BookingHandler) Advance(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID booking tidak valid."})
		return
	}
	var booking models.Booking
	find := h.DB.Where("id = ?", id)
	if shop, ok := staffPartner(c); ok {
		find = find.Where("service_id IN (?)", servicesOf(h.DB, shop))
	}
	if err := find.First(&booking).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Booking tidak ditemukan."})
		return
	}
	next, ok := models.BookingNext[booking.Status]
	if !ok {
		c.JSON(http.StatusConflict, gin.H{"error": "Booking ini udah selesai atau dibatalkan."})
		return
	}
	res := h.DB.Model(&models.Booking{}).
		Where("id = ? AND status = ?", id, booking.Status).
		Update("status", next)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal diperbarui."})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Status booking baru aja berubah. Muat ulang, ya."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": next})
}

// AdminCancel lets the shop cancel a booking that has not checked in.
func (h *BookingHandler) AdminCancel(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID booking tidak valid."})
		return
	}
	update := h.DB.Model(&models.Booking{}).Where("id = ? AND status = ?", id, models.BookingConfirmed)
	if shop, ok := staffPartner(c); ok {
		update = update.Where("service_id IN (?)", servicesOf(h.DB, shop))
	}
	res := update.Updates(map[string]interface{}{"status": models.BookingCancelled, "cancelled_at": h.now()})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Booking gagal dibatalkan."})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Booking tidak ditemukan atau udah berjalan."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// attachPickupProductNames names the items of each booking's pickup orders, so the
// shop knows what to hand over and the customer sees what they will collect.
func attachPickupProductNames(db *gorm.DB, bookings []models.Booking) error {
	var ids []uuid.UUID
	for _, b := range bookings {
		for _, o := range b.PickupOrders {
			for _, it := range o.Items {
				ids = append(ids, it.ProductID)
			}
		}
	}
	if len(ids) == 0 {
		return nil
	}
	var products []models.Product
	if err := db.Unscoped().Select("id", "name").Where("id IN ?", ids).Find(&products).Error; err != nil {
		return err
	}
	names := make(map[uuid.UUID]string, len(products))
	for _, p := range products {
		names[p.ID] = p.Name
	}
	for i := range bookings {
		for j := range bookings[i].PickupOrders {
			items := bookings[i].PickupOrders[j].Items
			for k := range items {
				items[k].ProductName = names[items[k].ProductID]
			}
		}
	}
	return nil
}
