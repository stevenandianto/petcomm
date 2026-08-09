package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Schema mirrors the PRD ERD: users 1—* pets, products, orders 1—* order_items.

// UserRole gates the Admin panel endpoints (PRD §4). Registration always yields
// RoleCustomer; RoleAdmin is granted out-of-band (see database.EnsureAdmin) so it
// can never be self-assigned through the public API.
type UserRole string

const (
	RoleCustomer UserRole = "customer"
	RoleAdmin    UserRole = "admin"
)

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	Email        string    `gorm:"uniqueIndex;not null" json:"email"`
	Name         string    `gorm:"not null" json:"name"`
	PasswordHash string    `gorm:"not null" json:"-"`
	Role         UserRole  `gorm:"not null;default:'customer'" json:"role"`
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
}

func (oi *OrderItem) BeforeCreate(*gorm.DB) error {
	if oi.ID == uuid.Nil {
		oi.ID = uuid.New()
	}
	return nil
}
