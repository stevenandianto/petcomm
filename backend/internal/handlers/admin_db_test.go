package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// adminRouter mounts the admin handlers without the role gate, which is covered
// separately in lifecycle_db_test.go. These tests are about what the handlers accept
// and change.
func adminRouter(db *gorm.DB) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := &AdminHandler{DB: db}
	r := gin.New()
	r.POST("/products", h.CreateProduct)
	r.PUT("/products/:id", h.UpdateProduct)
	r.DELETE("/products/:id", h.DeleteProduct)
	r.GET("/orders", h.ListOrders)
	r.PUT("/orders/:id/ship", h.ShipOrder)
	return r
}

func do(t *testing.T, r *gin.Engine, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reader *bytes.Reader
	if body == nil {
		reader = bytes.NewReader(nil)
	} else {
		raw, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, reader)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func validProduct() map[string]any {
	return map[string]any{
		"brand":       "TestBrand",
		"name":        "Test Kibble",
		"description": "For tests",
		"price":       50000,
		"stock":       10,
		"weightGrams": 1500,
		"category":    "food",
		"petCategory": "cat",
	}
}

func TestCreateProductValidatesInput(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)

	if w := do(t, r, http.MethodPost, "/products", validProduct()); w.Code != http.StatusCreated {
		t.Fatalf("a valid product should be accepted, got %d: %s", w.Code, w.Body)
	}

	bad := map[string]func(map[string]any){
		"no name":              func(p map[string]any) { delete(p, "name") },
		"negative price":       func(p map[string]any) { p["price"] = -1 },
		"negative stock":       func(p map[string]any) { p["stock"] = -5 },
		"no weight":            func(p map[string]any) { delete(p, "weightGrams") },
		"zero weight":          func(p map[string]any) { p["weightGrams"] = 0 },
		"absurd weight":        func(p map[string]any) { p["weightGrams"] = 10_000_000 },
		"unknown category":     func(p map[string]any) { p["category"] = "electronics" },
		"unknown pet category": func(p map[string]any) { p["petCategory"] = "dinosaur" },
		"no category":          func(p map[string]any) { delete(p, "category") },
		"no pet category":      func(p map[string]any) { delete(p, "petCategory") },
	}

	for label, mutate := range bad {
		t.Run(label, func(t *testing.T) {
			p := validProduct()
			mutate(p)
			if w := do(t, r, http.MethodPost, "/products", p); w.Code != http.StatusBadRequest {
				t.Errorf("want 400, got %d: %s", w.Code, w.Body)
			}
		})
	}

	// Only the one valid product should exist.
	var count int64
	db.Model(&models.Product{}).Count(&count)
	if count != 1 {
		t.Errorf("expected 1 product, found %d — a rejected payload was still saved", count)
	}
}

// A pet category outside the enum makes the product invisible to the personalised
// homepage, because nothing ever queries that value. Same failure the unvalidated
// petType caused on pet profiles.
func TestCreateProductRejectsCategoriesTheCatalogCannotShow(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)

	for _, pet := range models.PetTypes {
		p := validProduct()
		p["petCategory"] = string(pet)
		if w := do(t, r, http.MethodPost, "/products", p); w.Code != http.StatusCreated {
			t.Errorf("petCategory %q should be accepted, got %d", pet, w.Code)
		}
	}
	for _, cat := range models.ProductCategories {
		p := validProduct()
		p["category"] = cat
		if w := do(t, r, http.MethodPost, "/products", p); w.Code != http.StatusCreated {
			t.Errorf("category %q should be accepted, got %d", cat, w.Code)
		}
	}
}

// The previous implementation applied a map with Updates(), stripping only id and
// version, so every other column was writable — and creation bound straight into the
// model.
func TestProductWritesIgnoreFieldsTheAdminApiDoesNotOwn(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)

	created := validProduct()
	created["version"] = 999
	created["rating"] = 5.0
	created["reviewCount"] = 100000
	created["id"] = "11111111-2222-3333-4444-555555555555"

	w := do(t, r, http.MethodPost, "/products", created)
	if w.Code != http.StatusCreated {
		t.Fatalf("create: %d %s", w.Code, w.Body)
	}

	var product models.Product
	if err := db.First(&product).Error; err != nil {
		t.Fatalf("load: %v", err)
	}

	if product.ID.String() == "11111111-2222-3333-4444-555555555555" {
		t.Error("the client chose the product id")
	}
	if product.Version != 0 {
		t.Errorf("version = %d, want 0 — the client set the optimistic-lock counter", product.Version)
	}
	if product.Rating != 0 || product.ReviewCount != 0 {
		t.Errorf("rating/reviews = %v/%d — ratings would have to come from real reviews",
			product.Rating, product.ReviewCount)
	}

	// Same again through update.
	update := validProduct()
	update["name"] = "Renamed"
	update["version"] = 42
	update["rating"] = 4.9
	if w := do(t, r, http.MethodPut, "/products/"+product.ID.String(), update); w.Code != http.StatusOK {
		t.Fatalf("update: %d %s", w.Code, w.Body)
	}

	var updated models.Product
	db.First(&updated, "id = ?", product.ID)
	if updated.Name != "Renamed" {
		t.Errorf("name = %q, the update did not apply", updated.Name)
	}
	if updated.Version != 0 || updated.Rating != 0 {
		t.Errorf("version/rating = %d/%v — the update wrote fields it does not own",
			updated.Version, updated.Rating)
	}
}

func TestUpdateProductReturnsTheSavedRow(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)
	product := makeProduct(t, db, "Before", 10000, 1)

	body := validProduct()
	body["name"] = "After"
	body["stock"] = 42

	w := do(t, r, http.MethodPut, "/products/"+product.ID.String(), body)
	if w.Code != http.StatusOK {
		t.Fatalf("update: %d %s", w.Code, w.Body)
	}

	var res struct{ Product models.Product }
	if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode: %v", err)
	}
	// The map-based version responded with the pre-update copy, so the UI showed stale
	// values right after saving.
	if res.Product.Name != "After" || res.Product.Stock != 42 {
		t.Errorf("response is stale: %+v", res.Product)
	}
}

func TestDeleteProductReportsMissingProducts(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)
	product := makeProduct(t, db, "Doomed", 10000, 1)

	if w := do(t, r, http.MethodDelete, "/products/"+product.ID.String(), nil); w.Code != http.StatusOK {
		t.Fatalf("delete: %d %s", w.Code, w.Body)
	}

	// Deleting it again previously reported success, so a mistyped id looked like a
	// completed deletion.
	if w := do(t, r, http.MethodDelete, "/products/"+product.ID.String(), nil); w.Code != http.StatusNotFound {
		t.Errorf("deleting a gone product: want 404, got %d", w.Code)
	}
	if w := do(t, r, http.MethodDelete, "/products/not-a-uuid", nil); w.Code != http.StatusBadRequest {
		t.Errorf("malformed id: want 400, got %d", w.Code)
	}
}

func TestShipOrderStateMachine(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)

	user := makeUser(t, db, "buyer@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Shippable", 20000, 5)
	items := []models.OrderItem{{ProductID: product.ID, Quantity: 1, PriceAtPurchase: 20000}}

	unpaid := makeOrder(t, db, user.ID, models.StatusWaitingForPayment, 20000, items)
	paid := makeOrder(t, db, user.ID, models.StatusPaid, 20000, items)

	ship := map[string]any{"trackingNumber": "JNEREG24K821P9824"}

	// Shipping something nobody has paid for would send stock out the door for free.
	if w := do(t, r, http.MethodPut, "/orders/"+unpaid.ID.String()+"/ship", ship); w.Code != http.StatusConflict {
		t.Errorf("shipping an unpaid order: want 409, got %d", w.Code)
	}

	if w := do(t, r, http.MethodPut, "/orders/"+paid.ID.String()+"/ship", ship); w.Code != http.StatusOK {
		t.Fatalf("shipping a paid order: want 200, got %d: %s", w.Code, w.Body)
	}
	var shipped models.Order
	db.First(&shipped, "id = ?", paid.ID)
	if shipped.Status != models.StatusShipped {
		t.Errorf("status = %q", shipped.Status)
	}
	if shipped.TrackingNumber != "JNEREG24K821P9824" {
		t.Errorf("tracking number = %q", shipped.TrackingNumber)
	}
	if shipped.ShippedAt == nil {
		t.Error("shipped_at was not recorded, so the timeline has no time for this step")
	}

	// Shipping twice must not overwrite the first tracking number.
	if w := do(t, r, http.MethodPut, "/orders/"+paid.ID.String()+"/ship",
		map[string]any{"trackingNumber": "DIFFERENT12345"}); w.Code != http.StatusConflict {
		t.Errorf("re-shipping: want 409, got %d", w.Code)
	}
	db.First(&shipped, "id = ?", paid.ID)
	if shipped.TrackingNumber != "JNEREG24K821P9824" {
		t.Errorf("the tracking number was overwritten: %q", shipped.TrackingNumber)
	}

	// A blank or trivially short tracking number is not a tracking number.
	for _, tn := range []any{"", "ab", nil} {
		body := map[string]any{"trackingNumber": tn}
		if w := do(t, r, http.MethodPut, "/orders/"+paid.ID.String()+"/ship", body); w.Code != http.StatusBadRequest {
			t.Errorf("tracking number %v: want 400, got %d", tn, w.Code)
		}
	}
}

func TestAdminOrderListingFiltersByStatus(t *testing.T) {
	db := requireDB(t)
	r := adminRouter(db)

	user := makeUser(t, db, "lister@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Listed", 10000, 20)
	items := []models.OrderItem{{ProductID: product.ID, Quantity: 1, PriceAtPurchase: 10000}}

	makeOrder(t, db, user.ID, models.StatusWaitingForPayment, 10000, items)
	makeOrder(t, db, user.ID, models.StatusPaid, 10000, items)
	makeOrder(t, db, user.ID, models.StatusPaid, 10000, items)
	makeOrder(t, db, user.ID, models.StatusShipped, 10000, items)

	count := func(query string) int {
		w := do(t, r, http.MethodGet, "/orders"+query, nil)
		if w.Code != http.StatusOK {
			t.Fatalf("list%s: %d %s", query, w.Code, w.Body)
		}
		var res struct{ Orders []models.Order }
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("decode: %v", err)
		}
		return len(res.Orders)
	}

	if got := count(""); got != 4 {
		t.Errorf("unfiltered: got %d, want 4", got)
	}
	if got := count("?status=paid"); got != 2 {
		t.Errorf("paid: got %d, want 2", got)
	}
	if got := count("?status=shipped"); got != 1 {
		t.Errorf("shipped: got %d, want 1", got)
	}

	// An unrecognised status must not silently return everything, which would look
	// like the filter worked.
	if w := do(t, r, http.MethodGet, "/orders?status=teleported", nil); w.Code != http.StatusBadRequest {
		t.Errorf("unknown status: want 400, got %d", w.Code)
	}
}
