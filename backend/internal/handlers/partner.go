package handlers

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// PartnerHandler is the rest of the partner dashboard (PRD §3: catalog, grooming
// queue, customer database): the day's summary, the shop's services and its
// customers. One shop for now, so "partner" is whoever holds the admin role.
type PartnerHandler struct {
	DB *gorm.DB
	// Now is swappable so tests can pin the clock; nil means time.Now.
	Now func() time.Time
}

func (h *PartnerHandler) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

// lowStockAt is the stock level the summary warns about.
const lowStockAt = 5

type summaryProduct struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Stock int       `json:"stock"`
}

// Summary is the "Hari ini" page: what needs the shop today.
func (h *PartnerHandler) Summary(c *gin.Context) {
	now := h.now().In(jakarta)
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, jakarta)
	next := day.AddDate(0, 0, 1)

	var out struct {
		Date             string           `json:"date"`
		BookingsToday    int64            `json:"bookingsToday"`
		BookingsWaiting  int64            `json:"bookingsWaiting"`
		BookingsInShop   int64            `json:"bookingsInShop"`
		BookingsReady    int64            `json:"bookingsReady"`
		OrdersToShip     int64            `json:"ordersToShip"`
		OnlineRevenue    int64            `json:"onlineRevenue"`
		LowStock         []summaryProduct `json:"lowStock"`
		LowStockAt       int              `json:"lowStockAt"`
		CustomersTotal   int64            `json:"customersTotal"`
		ServicesInactive int64            `json:"servicesInactive"`
	}
	out.Date = day.Format(dayLayout)
	out.LowStockAt = lowStockAt
	out.LowStock = []summaryProduct{}

	today := h.DB.Model(&models.Booking{}).Where("starts_at >= ? AND starts_at < ?", day, next)
	var orderRevenue, bookingRevenue int64
	steps := []error{
		today.Session(&gorm.Session{}).Where("status <> ?", models.BookingCancelled).Count(&out.BookingsToday).Error,
		today.Session(&gorm.Session{}).Where("status = ?", models.BookingConfirmed).Count(&out.BookingsWaiting).Error,
		// In the shop and ready count whatever day they were booked for: a pet
		// checked in yesterday for a hotel stay is still the shop's today.
		h.DB.Model(&models.Booking{}).Where("status IN ?",
			[]models.BookingStatus{models.BookingCheckedIn, models.BookingInProgress}).Count(&out.BookingsInShop).Error,
		h.DB.Model(&models.Booking{}).Where("status = ?", models.BookingReadyForPickup).Count(&out.BookingsReady).Error,
		h.DB.Model(&models.Order{}).Where("status = ?", models.StatusPaid).Count(&out.OrdersToShip).Error,
		h.DB.Model(&models.Order{}).Where("paid_at >= ? AND paid_at < ? AND status <> ?", day, next, models.StatusCancelled).
			Select("COALESCE(SUM(total_amount), 0)").Scan(&orderRevenue).Error,
		h.DB.Model(&models.Booking{}).Where("paid_at >= ? AND paid_at < ?", day, next).
			Select("COALESCE(SUM(price), 0)").Scan(&bookingRevenue).Error,
		h.DB.Model(&models.Product{}).Where("stock <= ?", lowStockAt).Order("stock, name").Limit(10).
			Scan(&out.LowStock).Error,
		h.DB.Model(&models.User{}).Where("role = ?", models.RoleCustomer).Count(&out.CustomersTotal).Error,
		h.DB.Model(&models.Service{}).Where("inactive").Count(&out.ServicesInactive).Error,
	}
	for _, err := range steps {
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Ringkasan gagal dimuat."})
			return
		}
	}
	out.OnlineRevenue = orderRevenue + bookingRevenue
	c.JSON(http.StatusOK, out)
}

// serviceReq names the fields the shop may set, like productReq does for products.
type serviceReq struct {
	Kind            string `json:"kind" binding:"required,oneof=grooming daycare vet"`
	Name            string `json:"name" binding:"required,max=80"`
	Description     string `json:"description" binding:"max=500"`
	Price           int64  `json:"price" binding:"gte=0,lte=100000000"`
	DurationMinutes int    `json:"durationMinutes" binding:"gte=15,lte=1440"`
	Capacity        int    `json:"capacity" binding:"gte=1,lte=50"`
	PetCategory     string `json:"petCategory" binding:"omitempty,oneof=cat dog rabbit bird fish other"`
	Inactive        bool   `json:"inactive"`
}

// ListServices shows the shop every service, switched off ones included.
func (h *PartnerHandler) ListServices(c *gin.Context) {
	var services []models.Service
	if err := h.DB.Order("inactive, kind, price").Find(&services).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Layanan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"services": services})
}

func (h *PartnerHandler) CreateService(c *gin.Context) {
	var req serviceReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	service := models.Service{
		Kind:            req.Kind,
		Name:            strings.TrimSpace(req.Name),
		Description:     strings.TrimSpace(req.Description),
		Price:           req.Price,
		DurationMinutes: req.DurationMinutes,
		Capacity:        req.Capacity,
		PetCategory:     req.PetCategory,
		Inactive:        req.Inactive,
	}
	if service.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	if err := h.DB.Create(&service).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Layanan gagal disimpan."})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"service": service})
}

// UpdateService changes a service. Existing bookings keep the price they were made
// at, and a lower capacity never cancels anyone already booked.
func (h *PartnerHandler) UpdateService(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID layanan tidak valid."})
		return
	}
	var req serviceReq
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	res := h.DB.Model(&models.Service{}).Where("id = ?", id).Updates(map[string]interface{}{
		"kind":             req.Kind,
		"name":             strings.TrimSpace(req.Name),
		"description":      strings.TrimSpace(req.Description),
		"price":            req.Price,
		"duration_minutes": req.DurationMinutes,
		"capacity":         req.Capacity,
		"pet_category":     req.PetCategory,
		"inactive":         req.Inactive,
	})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Layanan gagal disimpan."})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Layanan tidak ditemukan."})
		return
	}
	var service models.Service
	if err := h.DB.First(&service, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Layanan gagal dimuat."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"service": service})
}

type customerPet struct {
	ID            uuid.UUID      `json:"id"`
	Name          string         `json:"name"`
	PetType       models.PetType `json:"petType"`
	Breed         string         `json:"breed"`
	Allergies     string         `json:"allergies"`
	VaccineStatus string         `json:"vaccineStatus"`
	// NextDueOn is the soonest next dose across the pet's passport records.
	NextDueOn string `json:"nextDueOn,omitempty"`
}

type customer struct {
	ID          uuid.UUID     `json:"id"`
	Name        string        `json:"name"`
	Email       string        `json:"email"`
	Phone       string        `json:"phone"`
	City        string        `json:"city"`
	JoinedAt    time.Time     `json:"joinedAt"`
	Pets        []customerPet `json:"pets"`
	Bookings    int64         `json:"bookings"`
	Orders      int64         `json:"orders"`
	Spent       int64         `json:"spent"`
	LastVisitAt *time.Time    `json:"lastVisitAt,omitempty"`
	LastOrderAt *time.Time    `json:"lastOrderAt,omitempty"`
}

// Customers is the customer database (PRD §3): who they are, their pets with
// vaccine status, and their history with the shop. ?q= searches name, email and
// phone. Bounded like the other admin lists.
func (h *PartnerHandler) Customers(c *gin.Context) {
	const limit = 200
	query := h.DB.Model(&models.User{}).Where("role = ?", models.RoleCustomer).Order("created_at desc").Limit(limit)
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		like := "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(q) + "%"
		query = query.Where("name ILIKE ? OR email ILIKE ? OR phone ILIKE ?", like, like, like)
	}
	var users []models.User
	if err := query.Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Pelanggan gagal dimuat."})
		return
	}
	customers := make([]customer, 0, len(users))
	if len(users) == 0 {
		c.JSON(http.StatusOK, gin.H{"customers": customers, "limit": limit})
		return
	}
	ids := make([]uuid.UUID, len(users))
	for i, u := range users {
		ids[i] = u.ID
	}

	var pets []models.Pet
	var records []models.HealthRecord
	var bookingStats []struct {
		UserID    uuid.UUID
		Count     int64
		LastVisit *time.Time
	}
	var orderStats []struct {
		UserID    uuid.UUID
		Count     int64
		Spent     int64
		LastOrder *time.Time
	}
	petsOfUsers := h.DB.Model(&models.Pet{}).Select("id").Where("user_id IN ?", ids)
	steps := []error{
		h.DB.Where("user_id IN ?", ids).Order("name").Find(&pets).Error,
		h.DB.Where("pet_id IN (?)", petsOfUsers).Order("given_on desc, created_at desc").Find(&records).Error,
		h.DB.Model(&models.Booking{}).
			Select("user_id, COUNT(*) AS count, MAX(starts_at) FILTER (WHERE status = ?) AS last_visit", models.BookingCompleted).
			Where("user_id IN ? AND status <> ?", ids, models.BookingCancelled).
			Group("user_id").Scan(&bookingStats).Error,
		// Orders count once paid; an unpaid checkout is not a purchase.
		h.DB.Model(&models.Order{}).
			Select("user_id, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS spent, MAX(created_at) AS last_order").
			Where("user_id IN ? AND status IN ?", ids,
				[]models.OrderStatus{models.StatusPaid, models.StatusShipped, models.StatusCompleted}).
			Group("user_id").Scan(&orderStats).Error,
	}
	for _, err := range steps {
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Pelanggan gagal dimuat."})
			return
		}
	}

	// Records are newest first: the first vaccine seen per pet is its latest dose.
	latestVaccine := map[uuid.UUID]models.HealthRecord{}
	nextDue := map[uuid.UUID]string{}
	latestOfKind := map[[2]string]bool{}
	for _, r := range records {
		key := [2]string{r.PetID.String(), r.Kind}
		if latestOfKind[key] {
			continue
		}
		latestOfKind[key] = true
		if r.Kind == "vaccine" {
			latestVaccine[r.PetID] = r
		}
		if r.NextDueOn != "" && (nextDue[r.PetID] == "" || r.NextDueOn < nextDue[r.PetID]) {
			nextDue[r.PetID] = r.NextDueOn
		}
	}
	now := h.now()
	petsByUser := map[uuid.UUID][]customerPet{}
	for _, p := range pets {
		petsByUser[p.UserID] = append(petsByUser[p.UserID], customerPet{
			ID: p.ID, Name: p.Name, PetType: p.PetType, Breed: p.Breed, Allergies: p.Allergies,
			VaccineStatus: vaccineStatus(latestVaccine[p.ID], now),
			NextDueOn:     nextDue[p.ID],
		})
	}
	for _, u := range users {
		ps := petsByUser[u.ID]
		if ps == nil {
			ps = []customerPet{}
		}
		customers = append(customers, customer{
			ID: u.ID, Name: u.Name, Email: u.Email, Phone: u.Phone, City: u.City,
			JoinedAt: u.CreatedAt, Pets: ps,
		})
	}
	byUser := map[uuid.UUID]*customer{}
	for i := range customers {
		byUser[customers[i].ID] = &customers[i]
	}
	for _, s := range bookingStats {
		byUser[s.UserID].Bookings = s.Count
		byUser[s.UserID].LastVisitAt = s.LastVisit
	}
	for _, s := range orderStats {
		byUser[s.UserID].Orders = s.Count
		byUser[s.UserID].Spent = s.Spent
		byUser[s.UserID].LastOrderAt = s.LastOrder
	}
	c.JSON(http.StatusOK, gin.H{"customers": customers, "limit": limit})
}
