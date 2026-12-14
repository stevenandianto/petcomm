package database

import (
	"context"
	"errors"

	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

func Connect(dsn string) (*gorm.DB, error) {
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		return nil, err
	}
	return db, nil
}

func ConnectRedis(url string) (*redis.Client, error) {
	opt, err := redis.ParseURL(url)
	if err != nil {
		return nil, err
	}
	client := redis.NewClient(opt)
	if err := client.Ping(context.Background()).Err(); err != nil {
		return nil, err
	}
	return client, nil
}

// AutoMigrate creates/updates tables from the models. For production, prefer the
// SQL files in migrations/ run through a migration tool.
func AutoMigrate(db *gorm.DB) error {
	return db.AutoMigrate(
		&models.User{},
		&models.Pet{},
		&models.Address{},
		&models.Product{},
		&models.Order{},
		&models.OrderItem{},
		&models.Service{},
		&models.Booking{},
		&models.HealthRecord{},
	)
}

// EnsureAdmin creates or promotes the bootstrap admin from ADMIN_EMAIL /
// ADMIN_PASSWORD (PRD §4). This is the only path that grants RoleAdmin: the public
// registration endpoint ignores any role in its payload, so admin cannot be
// self-assigned over HTTP.
//
// Returns whether a user was created, so the caller can log the distinction.
func EnsureAdmin(db *gorm.DB, email, password string) (created bool, err error) {
	if email == "" || password == "" {
		return false, nil
	}

	var user models.User
	err = db.Where("email = ?", email).First(&user).Error
	switch {
	case err == nil:
		// Existing account — promote only. The password is left alone so this can be
		// re-run on every boot without resetting a rotated credential.
		if user.Role == models.RoleAdmin {
			return false, nil
		}
		return false, db.Model(&user).Update("role", models.RoleAdmin).Error

	case errors.Is(err, gorm.ErrRecordNotFound):
		hash, hErr := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if hErr != nil {
			return false, hErr
		}
		admin := models.User{
			Email:        email,
			Name:         "Administrator",
			PasswordHash: string(hash),
			Role:         models.RoleAdmin,
		}
		return true, db.Create(&admin).Error

	default:
		return false, err
	}
}

// Seed inserts the demo catalog and services when their tables are empty.
func Seed(db *gorm.DB) error {
	if err := seedServices(db); err != nil {
		return err
	}
	var count int64
	db.Model(&models.Product{}).Count(&count)
	if count > 0 {
		return nil
	}
	products := []models.Product{
		{Brand: "WhiskerFeast", Name: "Salmon & Tuna Pâté", Description: "Wet food for adult cats — wild-caught salmon, no grains.", Price: 78000, Stock: 14, WeightGrams: 1500, Category: "food", PetCategory: "cat", Rating: 4.8, ReviewCount: 421},
		{Brand: "PawPantry", Name: "Indoor Chicken Crunch 2kg", Description: "Crunchy dry kibble for indoor cats.", Price: 165000, Stock: 32, WeightGrams: 2000, Category: "food", PetCategory: "cat", Rating: 4.7, ReviewCount: 318},
		{Brand: "Pouncely", Name: "Feather Wand on Spring", Description: "Interactive feather wand on a bouncy spring base.", Price: 45000, Stock: 60, WeightGrams: 150, Category: "toys", PetCategory: "cat", Rating: 4.6, ReviewCount: 211},
		{Brand: "VetGarden", Name: "Hairball Care Chews", Description: "Daily soft chews that help reduce hairballs.", Price: 92000, Stock: 8, WeightGrams: 300, Category: "health", PetCategory: "cat", Rating: 4.5, ReviewCount: 134},
		{Brand: "BarkBox", Name: "Beef & Sweet Potato Dinner", Description: "Grain-free wet dinner for adult dogs.", Price: 89000, Stock: 25, WeightGrams: 1500, Category: "food", PetCategory: "dog", Rating: 4.7, ReviewCount: 290},
		{Brand: "ChewWell", Name: "Dental Bones (Pack of 7)", Description: "One a day for clean teeth and fresh breath.", Price: 58000, Stock: 40, WeightGrams: 400, Category: "treats", PetCategory: "dog", Rating: 4.4, ReviewCount: 88},
	}
	return db.Create(&products).Error
}

func seedServices(db *gorm.DB) error {
	var count int64
	db.Model(&models.Service{}).Count(&count)
	if count > 0 {
		return nil
	}
	services := []models.Service{
		{Kind: "grooming", Name: "Mandi & Potong Kuku Kucing", Description: "Mandi, keringkan, sisir, dan potong kuku.", Price: 85000, DurationMinutes: 60, Capacity: 2, PetCategory: "cat"},
		{Kind: "grooming", Name: "Grooming Lengkap Anjing", Description: "Mandi, potong bulu, bersihkan telinga, dan potong kuku.", Price: 150000, DurationMinutes: 90, Capacity: 2, PetCategory: "dog"},
		{Kind: "daycare", Name: "Daycare Harian", Description: "Titip seharian, mulai dari jam yang kamu pilih.", Price: 120000, DurationMinutes: 480, Capacity: 5},
		{Kind: "vet", Name: "Konsultasi Kesehatan", Description: "Pemeriksaan umum dan konsultasi.", Price: 100000, DurationMinutes: 30, Capacity: 1},
	}
	return db.Create(&services).Error
}
