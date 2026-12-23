package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Schema mirrors the PRD ERD: users 1—* pets, products, orders 1—* order_items.

// UserRole gates the Admin panel endpoints (PRD §4). Registration always yields
// RoleCustomer; RoleAdmin is granted out-of-band (see database.EnsureAdmin) and
// RolePartner only by an admin, so neither can be self-assigned through the public API.
type UserRole string

const (
	RoleCustomer UserRole = "customer"
	RoleAdmin    UserRole = "admin"
	// RolePartner is a partner shop's staff login: the dashboard for that one shop
	// (its bookings, services and customers), never the platform's products or orders.
	RolePartner UserRole = "partner"
)

// Partner is one shop on the platform (PRD: grooming, hotel and vet partners). Its
// services are what customers book; its staff log in with RolePartner.
type Partner struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	Name      string    `gorm:"not null" json:"name"`
	City      string    `gorm:"not null;default:''" json:"city"`
	Address   string    `gorm:"not null;default:''" json:"address"`
	CreatedAt time.Time `json:"createdAt"`
}

func (p *Partner) BeforeCreate(*gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	Email        string    `gorm:"uniqueIndex;not null" json:"email"`
	Name         string    `gorm:"not null" json:"name"`
	PasswordHash string    `gorm:"not null" json:"-"`
	Role         UserRole  `gorm:"not null;default:'customer'" json:"role"`
	// PartnerID is the shop a RolePartner login works for; nil for everyone else.
	PartnerID *uuid.UUID `gorm:"type:uuid;index" json:"partnerId,omitempty"`
	// Collected at sign-up (design slide 23) and used to prefill checkout. Stored
	// rather than discarded: the sign-up form asks for both, and dropping input the
	// user typed is how destCity used to behave.
	Phone string `json:"phone"`
	City  string `json:"city"`
	// MarketingOptIn records the newsletter consent the sign-up form asks for.
	// Recorded rather than dropped: consent that was collected but never stored is
	// consent you cannot later prove you have.
	MarketingOptIn bool      `gorm:"not null;default:false" json:"marketingOptIn"`
	Pets           []Pet     `json:"pets,omitempty"`
	CreatedAt      time.Time `json:"createdAt"`
}

func (u *User) BeforeCreate(*gorm.DB) error {
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	if u.Role == "" {
		u.Role = RoleCustomer
	}
	return nil
}

// PetType drives homepage personalisation (FR-1.3), so it has to match the
// products' pet_category exactly — an unconstrained value silently personalises to
// nothing, because no product will ever match it.
type PetType string

const (
	PetCat    PetType = "cat"
	PetDog    PetType = "dog"
	PetRabbit PetType = "rabbit"
	PetBird   PetType = "bird"
	PetFish   PetType = "fish"
	PetOther  PetType = "other"
)

// PetTypes is the canonical list, in the order the UI should offer them.
var PetTypes = []PetType{PetCat, PetDog, PetRabbit, PetBird, PetFish, PetOther}

func (p PetType) Valid() bool {
	for _, t := range PetTypes {
		if p == t {
			return true
		}
	}
	return false
}

type Pet struct {
	ID       uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID   uuid.UUID `gorm:"type:uuid;index;not null" json:"userId"`
	Name     string    `gorm:"not null" json:"name"`
	PetType  PetType   `gorm:"not null" json:"petType"`
	Breed    string    `json:"breed"`
	AgeYears int       `json:"ageYears"`
	PhotoURL string    `json:"photoUrl"`
	// Pet Passport health profile (PRD Menu 3). Set through PUT /pets/:id/health, not
	// the profile form, so editing name or breed can't wipe them.
	WeightKg  float64 `gorm:"type:numeric(5,2);not null;default:0" json:"weightKg"`
	Allergies string  `gorm:"not null;default:''" json:"allergies"`
}

func (p *Pet) BeforeCreate(*gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

// Address is a saved shipping destination (FR-3.2: "memilih alamat pengiriman").
//
// Separate from the address copied onto an Order: this one is editable, the order's
// is a frozen record of where a parcel actually went.
type Address struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID uuid.UUID `gorm:"type:uuid;index;not null" json:"userId"`
	// Label is the user's own name for it — "Home", "Office" (design slide 36).
	Label         string `gorm:"not null" json:"label"`
	RecipientName string `gorm:"not null" json:"recipientName"`
	Phone         string `gorm:"not null" json:"phone"`
	AddressLine   string `gorm:"not null" json:"addressLine"`
	City          string `gorm:"not null" json:"city"`
	PostalCode    string `json:"postalCode"`
	// IsDefault: at most one per user. Enforced in the handler's transaction, not by
	// a constraint, because "at most one true per user" needs a partial unique index
	// that GORM's AutoMigrate will not create.
	IsDefault bool      `gorm:"not null;default:false" json:"isDefault"`
	CreatedAt time.Time `json:"createdAt"`
}

func (a *Address) BeforeCreate(*gorm.DB) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	return nil
}

// ProductCategories are the catalog filters from FR-2.1. Like PetType, an
// unconstrained value here makes a product unreachable: nothing lists a category the
// UI does not offer.
var ProductCategories = []string{"food", "treats", "toys", "health", "accessories", "grooming"}

type Product struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	Brand       string    `json:"brand"`
	Name        string    `gorm:"not null" json:"name"`
	Description string    `json:"description"`
	Price       int64     `gorm:"not null" json:"price"` // IDR, integer
	Stock       int       `gorm:"not null" json:"stock"`
	WeightGrams int       `gorm:"not null" json:"weightGrams"`
	Category    string    `gorm:"index" json:"category"`    // food|treats|toys|health|accessories|grooming
	PetCategory string    `gorm:"index" json:"petCategory"` // cat|dog|...
	Rating      float64   `json:"rating"`
	ReviewCount int       `json:"reviewCount"`
	// Version enables optimistic locking for stock safety (PRD §4A).
	Version int `gorm:"default:0" json:"-"`
}

func (p *Product) BeforeCreate(*gorm.DB) error {
	if p.ID == uuid.Nil {
		p.ID = uuid.New()
	}
	return nil
}

type OrderStatus string

const (
	StatusWaitingForPayment OrderStatus = "waiting_for_payment"
	StatusPaid              OrderStatus = "paid"
	StatusShipped           OrderStatus = "shipped"
	StatusCompleted         OrderStatus = "completed"
	// StatusCancelled is reached when the payment gateway reports deny/expire/cancel.
	// Stock reserved at checkout is returned to inventory on that transition.
	StatusCancelled OrderStatus = "cancelled"
)

type Order struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID       uuid.UUID `gorm:"type:uuid;index;not null" json:"userId"`
	TotalAmount  int64     `gorm:"not null" json:"totalAmount"`
	ShippingCost int64     `json:"shippingCost"`
	Courier      string    `json:"courier"`
	// Shipping destination, captured at checkout (FR-3.2). Denormalised onto the
	// order on purpose: the address a parcel shipped to must not change when the
	// user later edits their address book.
	RecipientName string `gorm:"not null" json:"recipientName"`
	Phone         string `gorm:"not null" json:"phone"`
	AddressLine   string `gorm:"not null" json:"addressLine"`
	City          string `gorm:"not null" json:"city"`
	PostalCode    string `json:"postalCode"`
	// PickupBookingID is set when the buyer collects the order at a grooming visit
	// instead of having it shipped (PRD: "Ambil Sekalian Grooming"). The address
	// fields then hold the shop, and shipping is free.
	PickupBookingID *uuid.UUID `gorm:"type:uuid;index" json:"pickupBookingId,omitempty"`
	// Payment session from the gateway, stored so requesting payment twice returns
	// the same page instead of asking Midtrans to create a second transaction for an
	// order_id it already holds — which it rejects. Keeping order_id equal to this
	// order's UUID is what lets the webhook resolve notifications back to it.
	PaymentToken       string      `json:"-"`
	PaymentRedirectURL string      `json:"paymentRedirectUrl,omitempty"`
	TrackingNumber     string      `json:"trackingNumber"`
	Status             OrderStatus `gorm:"not null;default:'waiting_for_payment'" json:"status"`
	Items              []OrderItem `json:"items,omitempty"`
	CreatedAt          time.Time   `json:"createdAt"`
	// When each transition happened. Nil means it has not occurred.
	//
	// Without these the status timeline (design slide 39) could only show which steps
	// are done, not when — and a timeline with invented timestamps is worse than none.
	// Pointers rather than zero times so "never happened" is distinguishable from
	// "happened at the zero instant".
	PaidAt      *time.Time `json:"paidAt,omitempty"`
	ShippedAt   *time.Time `json:"shippedAt,omitempty"`
	CompletedAt *time.Time `json:"completedAt,omitempty"`
	CancelledAt *time.Time `json:"cancelledAt,omitempty"`
}

func (o *Order) BeforeCreate(*gorm.DB) error {
	if o.ID == uuid.Nil {
		o.ID = uuid.New()
	}
	return nil
}

type OrderItem struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	OrderID         uuid.UUID `gorm:"type:uuid;index;not null" json:"orderId"`
	ProductID       uuid.UUID `gorm:"type:uuid;not null" json:"productId"`
	Quantity        int       `gorm:"not null" json:"quantity"`
	PriceAtPurchase int64     `gorm:"not null" json:"priceAtPurchase"`
	// ProductName is filled in where a list needs it (a shop handing over a pickup
	// order); it is not stored.
	ProductName string `gorm:"-" json:"productName,omitempty"`
}

func (oi *OrderItem) BeforeCreate(*gorm.DB) error {
	if oi.ID == uuid.Nil {
		oi.ID = uuid.New()
	}
	return nil
}

// ServiceKinds are the three Services categories in the PRD (Menu 2).
var ServiceKinds = []string{"grooming", "daycare", "vet"}

// Service is one bookable package (PRD Flow 3: "pilih paket layanan") offered by one
// partner shop, which manages it in the partner dashboard.
type Service struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	PartnerID   uuid.UUID `gorm:"type:uuid;index;not null" json:"partnerId"`
	Partner     *Partner  `json:"partner,omitempty"`
	Kind        string    `gorm:"index;not null" json:"kind"` // grooming|daycare|vet
	Name        string    `gorm:"not null" json:"name"`
	Description string    `json:"description"`
	Price       int64     `gorm:"not null" json:"price"` // IDR, integer
	// DurationMinutes is what the customer is told to expect. Slots are hourly
	// regardless; it does not change how many slots a booking takes.
	DurationMinutes int `gorm:"not null" json:"durationMinutes"`
	// Capacity is how many bookings one slot of this service can take.
	Capacity int `gorm:"not null" json:"capacity"`
	// PetCategory limits the service to one pet type; empty means any.
	PetCategory string `json:"petCategory"`
	// Inactive is set once the shop stops offering it. Services are switched off,
	// not deleted, because past bookings still point at them. Stored this way round
	// so the zero value is the column default: GORM writes a default in place of a
	// zero value, so a default of true could never store false.
	Inactive bool `gorm:"not null;default:false" json:"inactive"`
}

func (s *Service) BeforeCreate(*gorm.DB) error {
	if s.ID == uuid.Nil {
		s.ID = uuid.New()
	}
	return nil
}

// BookingStatus follows PRD Flow 3: Check-in → In Progress → Ready for Pick-up.
// There is no payment step yet: bookings are paid at the shop, so a new booking is
// confirmed straight away.
type BookingStatus string

const (
	BookingConfirmed      BookingStatus = "confirmed"
	BookingCheckedIn      BookingStatus = "checked_in"
	BookingInProgress     BookingStatus = "in_progress"
	BookingReadyForPickup BookingStatus = "ready_for_pickup"
	BookingCompleted      BookingStatus = "completed"
	BookingCancelled      BookingStatus = "cancelled"
)

// BookingNext is the one status the shop may move each status to.
var BookingNext = map[BookingStatus]BookingStatus{
	BookingConfirmed:      BookingCheckedIn,
	BookingCheckedIn:      BookingInProgress,
	BookingInProgress:     BookingReadyForPickup,
	BookingReadyForPickup: BookingCompleted,
}

type Booking struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;index;not null" json:"userId"`
	PetID     uuid.UUID `gorm:"type:uuid;not null" json:"petId"`
	ServiceID uuid.UUID `gorm:"type:uuid;index:idx_bookings_service_slot;not null" json:"serviceId"`
	StartsAt  time.Time `gorm:"index:idx_bookings_service_slot;not null" json:"startsAt"`
	// Price is frozen at booking time, like an order item's price.
	Price   int64         `gorm:"not null" json:"price"`
	Note    string        `json:"note"`
	Status  BookingStatus `gorm:"not null;default:'confirmed'" json:"status"`
	Service *Service      `json:"service,omitempty"`
	// Deleting a pet deletes its bookings: without the pet, the shop has nobody to
	// expect and the customer has nothing to come back for.
	Pet         *Pet       `gorm:"constraint:OnDelete:CASCADE" json:"pet,omitempty"`
	CreatedAt   time.Time  `json:"createdAt"`
	CancelledAt *time.Time `json:"cancelledAt,omitempty"`
	// PaidAt is set when Midtrans settles an online payment; nil means it is paid at
	// the shop (or not yet). It is separate from Status, which tracks the visit.
	PaidAt *time.Time `json:"paidAt,omitempty"`
	// The current Snap session. PaymentAttempt numbers the gateway order id
	// ("BK-<id>-<attempt>"): Midtrans never reuses an order id, so an expired or
	// denied payment needs a new one to try again.
	PaymentToken       string `gorm:"not null;default:''" json:"-"`
	PaymentRedirectURL string `gorm:"not null;default:''" json:"-"`
	PaymentAttempt     int    `gorm:"not null;default:0" json:"-"`
	// VaccineStatus is worked out from the pet's passport when listing (none, active,
	// expired); it is not stored.
	VaccineStatus string `gorm:"-" json:"vaccineStatus,omitempty"`
	// PickupOrders are shop orders the customer collects at this visit.
	PickupOrders []Order `gorm:"foreignKey:PickupBookingID;constraint:OnDelete:SET NULL" json:"pickupOrders,omitempty"`
}

func (b *Booking) BeforeCreate(*gorm.DB) error {
	if b.ID == uuid.Nil {
		b.ID = uuid.New()
	}
	return nil
}

// ---- Pet Passport (PRD Menu 3) ------------------------------------------------

// HealthRecordKinds are the three things the PRD asks the passport to track.
var HealthRecordKinds = []string{"vaccine", "flea", "deworm"}

// HealthRecord is one entry in a pet's passport: a vaccine, flea or deworming dose.
//
// Dates are calendar days ("2026-12-14"), stored as text: a day has no time zone, and a
// timestamp would show the day before for anyone west of the server.
type HealthRecord struct {
	ID    uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	PetID uuid.UUID `gorm:"type:uuid;index;not null" json:"petId"`
	// Deleting a pet deletes its passport.
	Pet       *Pet      `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Kind      string    `gorm:"not null" json:"kind"`
	Name      string    `gorm:"not null" json:"name"`
	GivenOn   string    `gorm:"not null" json:"givenOn"`
	NextDueOn string    `gorm:"not null;default:''" json:"nextDueOn"` // empty: none planned
	Note      string    `gorm:"not null;default:''" json:"note"`
	CreatedAt time.Time `json:"createdAt"`
}

func (r *HealthRecord) BeforeCreate(*gorm.DB) error {
	if r.ID == uuid.Nil {
		r.ID = uuid.New()
	}
	return nil
}
