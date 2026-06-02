package database

import (
	"context"

	"github.com/redis/go-redis/v9"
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
		&models.Product{},
		&models.Order{},
		&models.OrderItem{},
	)
}

// Seed inserts the demo catalog if products are empty.
func Seed(db *gorm.DB) error {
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
