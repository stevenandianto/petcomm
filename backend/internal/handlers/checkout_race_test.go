package handlers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

// The PRD calls this out as the critical requirement (§4A): "sistem harus memastikan
// stok tidak minus jika ada dua user klik Bayar di milidetik yang sama."
//
// It is also the one thing in this codebase that reading cannot verify. The handler
// takes a row lock inside a transaction; whether that actually serialises concurrent
// checkouts depends on the database, so the only honest test runs real concurrent
// requests against real PostgreSQL and checks the arithmetic afterwards.

// checkoutRouter wires the real handler with authentication faked, so the test
// exercises the transaction rather than the login flow.
func checkoutRouter(db *gorm.DB, userIDFor func(*http.Request) uuid.UUID) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := &OrderHandler{DB: db, Shipping: services.NewShippingService("")}

	r := gin.New()
	r.POST("/checkout", func(c *gin.Context) {
		c.Set("userID", userIDFor(c.Request))
		h.Checkout(c)
	})
	return r
}

func checkoutBody(productID uuid.UUID, quantity int) []byte {
	body, _ := json.Marshal(map[string]any{
		"items":   []map[string]any{{"productId": productID.String(), "quantity": quantity}},
		"courier": "JNE REG",
		"address": map[string]string{
			"recipientName": "Test Recipient",
			"phone":         "+628000000000",
			"addressLine":   "Jl. Test 1",
			"city":          "jakarta",
		},
	})
	return body
}

func TestConcurrentCheckoutNeverOversells(t *testing.T) {
	db := requireDB(t)

	const (
		stock    = 10
		buyers   = 40 // four times the stock, so most must be refused
		perOrder = 1
	)

	product := makeProduct(t, db, "Contested Kibble", 50000, stock)

	// Distinct users, because a real race is between different people.
	users := make([]models.User, buyers)
	for i := range users {
		users[i] = makeUser(t, db, fmt.Sprintf("racer%d@example.test", i), models.RoleCustomer)
	}

	// Each request carries its buyer's index in a header so the fake auth can resolve
	// it without shared mutable state.
	router := checkoutRouter(db, func(r *http.Request) uuid.UUID {
		var idx int
		_, _ = fmt.Sscanf(r.Header.Get("X-Test-User"), "%d", &idx)
		return users[idx].ID
	})

	// One barrier released at once, to make the requests actually overlap rather than
	// queue behind each other's setup.
	var start sync.WaitGroup
	start.Add(1)
	var done sync.WaitGroup

	codes := make([]int, buyers)
	for i := 0; i < buyers; i++ {
		done.Add(1)
		go func(i int) {
			defer done.Done()
			start.Wait()

			req := httptest.NewRequest(http.MethodPost, "/checkout", bytes.NewReader(checkoutBody(product.ID, perOrder)))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Test-User", fmt.Sprint(i))
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			codes[i] = w.Code
		}(i)
	}
	start.Done()
	done.Wait()

	var created, conflicts, other int
	for _, code := range codes {
		switch code {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
			conflicts++
		default:
			other++
		}
	}

	t.Logf("created=%d conflict=%d other=%d", created, conflicts, other)

	// The whole point: stock must never go negative.
	if remaining := stockOf(t, db, product.ID); remaining < 0 {
		t.Fatalf("stock went negative: %d — the row lock is not holding", remaining)
	} else if remaining != 0 {
		t.Errorf("expected all %d units sold, %d left", stock, remaining)
	}

	if created != stock/perOrder {
		t.Errorf("expected exactly %d successful checkouts, got %d", stock/perOrder, created)
	}
	if other != 0 {
		t.Errorf("%d requests failed for reasons other than stock — see the log above", other)
	}

	// Orders and their items must agree with the stock that left. An order created
	// without its stock decremented would be a silent oversell.
	var soldUnits int64
	if err := db.Model(&models.OrderItem{}).
		Select("COALESCE(SUM(quantity), 0)").
		Scan(&soldUnits).Error; err != nil {
		t.Fatalf("sum order items: %v", err)
	}
	if soldUnits != int64(stock) {
		t.Errorf("order items account for %d units but %d left inventory", soldUnits, stock)
	}
}

// A single buyer racing themselves — double-submitted form, impatient double click —
// must not be able to take more than exists either.
func TestSameBuyerConcurrentCheckoutNeverOversells(t *testing.T) {
	db := requireDB(t)

	const stock = 5
	product := makeProduct(t, db, "Double Clicked Treats", 30000, stock)
	user := makeUser(t, db, "doubleclicker@example.test", models.RoleCustomer)

	router := checkoutRouter(db, func(*http.Request) uuid.UUID { return user.ID })

	var start sync.WaitGroup
	start.Add(1)
	var done sync.WaitGroup

	const attempts = 20
	codes := make([]int, attempts)
	for i := 0; i < attempts; i++ {
		done.Add(1)
		go func(i int) {
			defer done.Done()
			start.Wait()
			req := httptest.NewRequest(http.MethodPost, "/checkout", bytes.NewReader(checkoutBody(product.ID, 1)))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			codes[i] = w.Code
		}(i)
	}
	start.Done()
	done.Wait()

	created := 0
	for _, c := range codes {
		if c == http.StatusCreated {
			created++
		}
	}

	if remaining := stockOf(t, db, product.ID); remaining < 0 {
		t.Fatalf("stock went negative: %d", remaining)
	}
	if created != stock {
		t.Errorf("expected %d successes, got %d", stock, created)
	}
}

// A multi-item order must be all-or-nothing: if the second product cannot be
// satisfied, the first must not be decremented.
func TestCheckoutRollsBackPartialStockDecrements(t *testing.T) {
	db := requireDB(t)

	plenty := makeProduct(t, db, "Plentiful Food", 40000, 50)
	scarce := makeProduct(t, db, "Nearly Gone", 60000, 1)
	user := makeUser(t, db, "multibuyer@example.test", models.RoleCustomer)

	router := checkoutRouter(db, func(*http.Request) uuid.UUID { return user.ID })

	body, _ := json.Marshal(map[string]any{
		"items": []map[string]any{
			{"productId": plenty.ID.String(), "quantity": 2},
			{"productId": scarce.ID.String(), "quantity": 5}, // only 1 in stock
		},
		"courier": "JNE REG",
		"address": map[string]string{
			"recipientName": "Test Recipient",
			"phone":         "+628000000000",
			"addressLine":   "Jl. Test 1",
			"city":          "jakarta",
		},
	})

	req := httptest.NewRequest(http.MethodPost, "/checkout", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	if w.Code != http.StatusConflict {
		t.Fatalf("want 409 for insufficient stock, got %d: %s", w.Code, w.Body)
	}

	// The first product was locked and decremented before the second failed; the
	// transaction must have undone it.
	if got := stockOf(t, db, plenty.ID); got != 50 {
		t.Errorf("first product should be untouched at 50, got %d — the rollback did not happen", got)
	}
	if got := stockOf(t, db, scarce.ID); got != 1 {
		t.Errorf("second product should be untouched at 1, got %d", got)
	}

	var orders int64
	db.Model(&models.Order{}).Count(&orders)
	if orders != 0 {
		t.Errorf("a failed checkout left %d order(s) behind", orders)
	}
}
