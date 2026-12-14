package handlers

import (
	"fmt"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/stevenandianto/petcomm/backend/internal/database"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// Harness for tests that need a real PostgreSQL.
//
// The checkout path relies on SELECT ... FOR UPDATE, which is the mechanism the PRD
// calls critical (§4A). There is no way to test it against a mock or an in-memory
// database — row locking either exists in the engine or it does not. So these tests
// use a real one, and skip with an explanation when none is configured rather than
// failing, so `go test ./...` still works on a machine without Postgres.
//
// Default target is a database named petcommerce_test, deliberately separate from the
// development database: these tests truncate tables.
const defaultTestDSN = "postgres://petcommerce:petcommerce@localhost:5432/petcommerce_test?sslmode=disable"

var (
	testDBOnce sync.Once
	testDB     *gorm.DB
	testDBErr  error
)

// openTestDB connects once per process and migrates the schema.
func openTestDB() (*gorm.DB, error) {
	testDBOnce.Do(func() {
		dsn := os.Getenv("TEST_DATABASE_URL")
		if dsn == "" {
			dsn = defaultTestDSN
		}

		db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
			// The default logger prints every statement, which buries the actual test
			// output — and these tests issue a lot of statements on purpose.
			Logger: logger.Default.LogMode(logger.Silent),
		})
		if err != nil {
			testDBErr = err
			return
		}
		if err := database.AutoMigrate(db); err != nil {
			testDBErr = fmt.Errorf("migrate: %w", err)
			return
		}
		testDB = db
	})
	return testDB, testDBErr
}

// requireDB gives a test a clean database, or skips it.
func requireDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := openTestDB()
	if err != nil {
		t.Skipf(
			"skipping: no test database (%v)\n"+
				"  create one with:  docker exec petcomm-db-1 createdb -U petcommerce petcommerce_test\n"+
				"  or point TEST_DATABASE_URL at your own",
			err,
		)
	}

	truncateAll(t, db)
	return db
}

// truncateAll empties every table. CASCADE handles the foreign keys, and RESTART
// IDENTITY keeps sequences from drifting across runs.
func truncateAll(t *testing.T, db *gorm.DB) {
	t.Helper()
	err := db.Exec(`TRUNCATE TABLE health_records, bookings, services, partners, order_items, orders, addresses, pets, products, users RESTART IDENTITY CASCADE`).Error
	if err != nil {
		t.Fatalf("truncate: %v", err)
	}
}

func makeUser(t *testing.T, db *gorm.DB, email string, role models.UserRole) models.User {
	t.Helper()
	user := models.User{
		Email:        email,
		Name:         "Test " + email,
		PasswordHash: "not-a-real-hash",
		Role:         role,
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	return user
}

func makeProduct(t *testing.T, db *gorm.DB, name string, price int64, stock int) models.Product {
	t.Helper()
	product := models.Product{
		Brand:       "TestBrand",
		Name:        name,
		Description: "for tests",
		Price:       price,
		Stock:       stock,
		WeightGrams: 1000,
		Category:    "food",
		PetCategory: "cat",
	}
	if err := db.Create(&product).Error; err != nil {
		t.Fatalf("create product: %v", err)
	}
	return product
}

func makeOrder(t *testing.T, db *gorm.DB, userID uuid.UUID, status models.OrderStatus, total int64, items []models.OrderItem) models.Order {
	t.Helper()
	order := models.Order{
		UserID:        userID,
		TotalAmount:   total,
		ShippingCost:  0,
		Courier:       "JNE REG",
		RecipientName: "Test Recipient",
		Phone:         "+628000000000",
		AddressLine:   "Jl. Test 1",
		City:          "jakarta",
		Status:        status,
		Items:         items,
		CreatedAt:     time.Now(),
	}
	if err := db.Create(&order).Error; err != nil {
		t.Fatalf("create order: %v", err)
	}
	return order
}

func stockOf(t *testing.T, db *gorm.DB, productID uuid.UUID) int {
	t.Helper()
	var product models.Product
	if err := db.Select("stock").First(&product, "id = ?", productID).Error; err != nil {
		t.Fatalf("read stock: %v", err)
	}
	return product.Stock
}
