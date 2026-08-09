package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/middleware"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

// Tests for behaviour that only exists once a database is involved: the admin role
// gate, and the webhook's effect on order state and inventory. These were verified by
// hand against a running stack; here they run on every `go test`.

const dbTestSecret = "db-test-secret-that-is-long-enough"

// securedRouter builds routes behind the real auth middleware, so tokens and the role
// gate are exercised as they are in production rather than bypassed.
func securedRouter(db *gorm.DB, register func(*gin.RouterGroup, *middleware.Auth)) (*gin.Engine, *middleware.Auth) {
	gin.SetMode(gin.TestMode)
	auth := middleware.NewAuth(dbTestSecret)
	r := gin.New()
	g := r.Group("")
	register(g, auth)
	return r, auth
}

func tokenFor(t *testing.T, auth *middleware.Auth, user models.User) string {
	t.Helper()
	token, err := auth.GenerateToken(user.ID, user.Role)
	if err != nil {
		t.Fatalf("GenerateToken: %v", err)
	}
	return token
}

func TestAdminRoutesRefuseCustomers(t *testing.T) {
	db := requireDB(t)

	customer := makeUser(t, db, "customer@example.test", models.RoleCustomer)
	admin := makeUser(t, db, "admin@example.test", models.RoleAdmin)
	product := makeProduct(t, db, "Deletable", 10000, 5)

	adminH := &AdminHandler{DB: db}
	r, auth := securedRouter(db, func(g *gin.RouterGroup, a *middleware.Auth) {
		g.Use(a.Required(), a.RequireAdmin(db))
		g.GET("/admin/orders/paid", adminH.ListPaidOrders)
		g.DELETE("/admin/products/:id", adminH.DeleteProduct)
	})

	call := func(method, path, token string) int {
		req := httptest.NewRequest(method, path, nil)
		req.AddCookie(&http.Cookie{Name: "pc_token", Value: token})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}

	customerToken := tokenFor(t, auth, customer)

	// Before the role gate existed, both of these succeeded for any registered user.
	if code := call(http.MethodGet, "/admin/orders/paid", customerToken); code != http.StatusForbidden {
		t.Errorf("customer reading all paid orders: want 403, got %d", code)
	}
	if code := call(http.MethodDelete, "/admin/products/"+product.ID.String(), customerToken); code != http.StatusForbidden {
		t.Errorf("customer deleting a product: want 403, got %d", code)
	}
	if stockOf(t, db, product.ID) != 5 {
		t.Error("the product was modified by a customer")
	}
	var remaining int64
	db.Model(&models.Product{}).Count(&remaining)
	if remaining != 1 {
		t.Errorf("product count is %d — a customer deleted it", remaining)
	}

	// The same routes must still work for a real admin.
	if code := call(http.MethodGet, "/admin/orders/paid", tokenFor(t, auth, admin)); code != http.StatusOK {
		t.Errorf("admin reading paid orders: want 200, got %d", code)
	}
}

// RequireAdmin reads the role from the database rather than the token, so revoking
// admin takes effect immediately instead of when the 7-day token expires.
func TestAdminGateUsesCurrentRoleNotTheToken(t *testing.T) {
	db := requireDB(t)

	user := makeUser(t, db, "demoted@example.test", models.RoleAdmin)
	adminH := &AdminHandler{DB: db}
	r, auth := securedRouter(db, func(g *gin.RouterGroup, a *middleware.Auth) {
		g.Use(a.Required(), a.RequireAdmin(db))
		g.GET("/admin/orders/paid", adminH.ListPaidOrders)
	})

	// Issued while they were an admin, and still perfectly valid afterwards.
	token := tokenFor(t, auth, user)

	call := func() int {
		req := httptest.NewRequest(http.MethodGet, "/admin/orders/paid", nil)
		req.AddCookie(&http.Cookie{Name: "pc_token", Value: token})
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}

	if code := call(); code != http.StatusOK {
		t.Fatalf("admin should be allowed: got %d", code)
	}

	if err := db.Model(&models.User{}).Where("id = ?", user.ID).
		Update("role", models.RoleCustomer).Error; err != nil {
		t.Fatalf("demote: %v", err)
	}

	if code := call(); code != http.StatusForbidden {
		t.Errorf("a demoted admin still has access with their old token: got %d", code)
	}
}

// webhookRouter wires the real payment handler, which needs no auth by design.
func webhookRouter(db *gorm.DB, serverKey string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := &PaymentHandler{DB: db, ServerKey: serverKey}
	r := gin.New()
	r.POST("/webhook", h.Webhook)
	return r
}

func postNotification(t *testing.T, r *gin.Engine, serverKey string, n midtransNotification) *httptest.ResponseRecorder {
	t.Helper()
	n.SignatureKey = n.signature(serverKey)
	raw, _ := json.Marshal(n)
	req := httptest.NewRequest(http.MethodPost, "/webhook", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestWebhookSettlementIsIdempotent(t *testing.T) {
	db := requireDB(t)

	const key = "server-key-for-tests"
	user := makeUser(t, db, "payer@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Paid Item", 78000, 10)
	order := makeOrder(t, db, user.ID, models.StatusWaitingForPayment, 78000, []models.OrderItem{
		{ProductID: product.ID, Quantity: 1, PriceAtPurchase: 78000},
	})

	r := webhookRouter(db, key)
	notif := midtransNotification{
		OrderID:           order.ID.String(),
		TransactionStatus: "settlement",
		StatusCode:        "200",
		GrossAmount:       "78000.00",
	}

	if w := postNotification(t, r, key, notif); w.Code != http.StatusOK {
		t.Fatalf("first notification: want 200, got %d: %s", w.Code, w.Body)
	}

	var paid models.Order
	if err := db.First(&paid, "id = ?", order.ID).Error; err != nil {
		t.Fatalf("reload: %v", err)
	}
	if paid.Status != models.StatusPaid {
		t.Fatalf("status = %q, want paid", paid.Status)
	}
	if paid.PaidAt == nil {
		t.Error("paid_at was not recorded, so the timeline has nothing to show")
	}

	// Gateways retry. A replay must not disturb anything.
	if w := postNotification(t, r, key, notif); w.Code != http.StatusOK {
		t.Errorf("replay: want 200, got %d: %s", w.Code, w.Body)
	}
	if got := stockOf(t, db, product.ID); got != 10 {
		t.Errorf("a settlement replay changed stock to %d", got)
	}

	// And a replay arriving after the order shipped must not drag it back to paid.
	if err := db.Model(&models.Order{}).Where("id = ?", order.ID).
		Update("status", models.StatusShipped).Error; err != nil {
		t.Fatalf("ship: %v", err)
	}
	if w := postNotification(t, r, key, notif); w.Code != http.StatusOK {
		t.Errorf("late replay: want 200, got %d", w.Code)
	}
	var after models.Order
	db.First(&after, "id = ?", order.ID)
	if after.Status != models.StatusShipped {
		t.Errorf("a late settlement replay moved a shipped order to %q", after.Status)
	}
}

func TestWebhookAmountMismatchIsRefused(t *testing.T) {
	db := requireDB(t)

	const key = "server-key-for-tests"
	user := makeUser(t, db, "shortpayer@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Expensive Item", 96000, 4)
	order := makeOrder(t, db, user.ID, models.StatusWaitingForPayment, 96000, []models.OrderItem{
		{ProductID: product.ID, Quantity: 1, PriceAtPurchase: 96000},
	})

	r := webhookRouter(db, key)
	w := postNotification(t, r, key, midtransNotification{
		OrderID:           order.ID.String(),
		TransactionStatus: "settlement",
		StatusCode:        "200",
		GrossAmount:       "1000.00", // correctly signed, but not what we charged
	})

	if w.Code != http.StatusConflict {
		t.Fatalf("want 409 for an amount mismatch, got %d: %s", w.Code, w.Body)
	}
	var after models.Order
	db.First(&after, "id = ?", order.ID)
	if after.Status != models.StatusWaitingForPayment {
		t.Errorf("underpayment marked the order %q", after.Status)
	}
}

// Checkout reserves stock up front. If the payment never arrives, that reservation
// has to come back — otherwise every abandoned checkout permanently burns inventory.
func TestWebhookExpiryRestocksExactlyOnce(t *testing.T) {
	db := requireDB(t)

	const key = "server-key-for-tests"
	user := makeUser(t, db, "abandoner@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Reserved Item", 50000, 7) // 7 left after reserving 3
	order := makeOrder(t, db, user.ID, models.StatusWaitingForPayment, 150000, []models.OrderItem{
		{ProductID: product.ID, Quantity: 3, PriceAtPurchase: 50000},
	})

	r := webhookRouter(db, key)
	notif := midtransNotification{
		OrderID:           order.ID.String(),
		TransactionStatus: "expire",
		StatusCode:        "202",
		GrossAmount:       "150000.00",
	}

	if w := postNotification(t, r, key, notif); w.Code != http.StatusOK {
		t.Fatalf("expiry: want 200, got %d: %s", w.Code, w.Body)
	}
	if got := stockOf(t, db, product.ID); got != 10 {
		t.Errorf("stock is %d, want 10 — the reserved 3 were not returned", got)
	}

	var cancelled models.Order
	db.First(&cancelled, "id = ?", order.ID)
	if cancelled.Status != models.StatusCancelled {
		t.Errorf("status = %q, want cancelled", cancelled.Status)
	}
	if cancelled.CancelledAt == nil {
		t.Error("cancelled_at was not recorded")
	}

	// Retries must not credit the stock twice — that would invent inventory.
	if w := postNotification(t, r, key, notif); w.Code != http.StatusOK {
		t.Errorf("expiry replay: want 200, got %d", w.Code)
	}
	if got := stockOf(t, db, product.ID); got != 10 {
		t.Errorf("an expiry replay double-restocked to %d", got)
	}
}

// Confirming receipt is what finally reaches the PRD's last status, and it must belong
// to the buyer alone.
func TestReceivedRequiresShippedAndOwnership(t *testing.T) {
	db := requireDB(t)

	owner := makeUser(t, db, "owner@example.test", models.RoleCustomer)
	stranger := makeUser(t, db, "stranger@example.test", models.RoleCustomer)
	product := makeProduct(t, db, "Delivered Item", 20000, 3)

	h := &OrderHandler{DB: db}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/orders/:id/received", func(c *gin.Context) {
		var id uuid.UUID
		if c.Request.Header.Get("X-Test-As") == "stranger" {
			id = stranger.ID
		} else {
			id = owner.ID
		}
		c.Set("userID", id)
		h.Received(c)
	})

	call := func(orderID uuid.UUID, as string) int {
		req := httptest.NewRequest(http.MethodPost, "/orders/"+orderID.String()+"/received", nil)
		req.Header.Set("X-Test-As", as)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}

	items := []models.OrderItem{{ProductID: product.ID, Quantity: 1, PriceAtPurchase: 20000}}

	paidOrder := makeOrder(t, db, owner.ID, models.StatusPaid, 20000, items)
	if code := call(paidOrder.ID, "owner"); code != http.StatusConflict {
		t.Errorf("confirming a paid-but-unshipped order: want 409, got %d", code)
	}

	shipped := makeOrder(t, db, owner.ID, models.StatusShipped, 20000, items)
	if code := call(shipped.ID, "stranger"); code != http.StatusConflict {
		t.Errorf("a stranger confirming someone else's delivery: want refusal, got %d", code)
	}
	var untouched models.Order
	db.First(&untouched, "id = ?", shipped.ID)
	if untouched.Status != models.StatusShipped {
		t.Fatalf("a stranger changed the order to %q", untouched.Status)
	}

	if code := call(shipped.ID, "owner"); code != http.StatusOK {
		t.Fatalf("the buyer confirming delivery: want 200, got %d", code)
	}
	var done models.Order
	db.First(&done, "id = ?", shipped.ID)
	if done.Status != models.StatusCompleted {
		t.Errorf("status = %q, want completed", done.Status)
	}
	if done.CompletedAt == nil {
		t.Error("completed_at was not recorded")
	}

	// Confirming twice is not an error worth surprising anyone with, but it must not
	// change anything either.
	if code := call(shipped.ID, "owner"); code != http.StatusConflict {
		t.Errorf("second confirmation: want 409, got %d", code)
	}
}
