package handlers

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/stevenandianto/petcomm/backend/internal/models"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

func TestBookingGatewayIDRoundTrips(t *testing.T) {
	id := uuid.New()
	got, attempt, ok := parseBookingGatewayID(bookingGatewayID(id, 3))
	if !ok || got != id || attempt != 3 {
		t.Fatalf("round trip = %v %d %v", got, attempt, ok)
	}
	for _, bad := range []string{"", id.String(), "BK-" + id.String(), "BK-nope-1", "BK-" + id.String() + "-x", "BK-" + id.String() + "--1"} {
		if _, _, ok := parseBookingGatewayID(bad); ok {
			t.Errorf("%q parsed as a booking id", bad)
		}
	}
}

// stubSnap is a fake Midtrans Snap endpoint that records the order ids it was asked for.
type stubSnap struct {
	mu       sync.Mutex
	orderIDs []string
	finishes []string
}

func (s *stubSnap) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body)
	var body struct {
		TransactionDetails struct {
			OrderID string `json:"order_id"`
		} `json:"transaction_details"`
		Callbacks struct {
			Finish string `json:"finish"`
		} `json:"callbacks"`
	}
	_ = json.Unmarshal(raw, &body)
	s.mu.Lock()
	s.orderIDs = append(s.orderIDs, body.TransactionDetails.OrderID)
	s.finishes = append(s.finishes, body.Callbacks.Finish)
	s.mu.Unlock()
	w.WriteHeader(http.StatusCreated)
	_, _ = w.Write([]byte(`{"token":"tok-` + body.TransactionDetails.OrderID + `","redirect_url":"https://pay.test/` + body.TransactionDetails.OrderID + `"}`))
}

func TestBookingPaymentFlow(t *testing.T) {
	db := requireDB(t)
	const key = "server-key-for-tests"

	snap := &stubSnap{}
	gateway := httptest.NewServer(snap)
	defer gateway.Close()

	owner := makeUser(t, db, "booker@example.test", models.RoleCustomer)
	other := makeUser(t, db, "stranger@example.test", models.RoleCustomer)
	service := makeService(t, db, 2, "")
	pet := makePet(t, db, owner.ID, models.PetCat)
	booking := models.Booking{UserID: owner.ID, PetID: pet.ID, ServiceID: service.ID, StartsAt: tomorrow10, Price: service.Price, Status: models.BookingConfirmed}
	if err := db.Create(&booking).Error; err != nil {
		t.Fatalf("create booking: %v", err)
	}

	gin.SetMode(gin.TestMode)
	h := &BookingHandler{
		DB:        db,
		Now:       func() time.Time { return bookingNow },
		Payments:  &services.PaymentService{ServerKey: key, BaseURL: gateway.URL, HTTP: gateway.Client()},
		FinishURL: "http://shop.test/bookings",
	}
	r := gin.New()
	auth := func(c *gin.Context) { c.Set("userID", uuid.MustParse(c.GetHeader("X-Test-User"))) }
	r.POST("/bookings/:id/payment", auth, h.Pay)
	r.POST("/bookings/:id/cancel", auth, h.Cancel)
	hook := webhookRouter(db, key)

	pay := func(user models.User) *httptest.ResponseRecorder {
		return doJSON(r, http.MethodPost, "/bookings/"+booking.ID.String()+"/payment", user.ID.String(), nil)
	}
	reload := func() models.Booking {
		var b models.Booking
		if err := db.First(&b, "id = ?", booking.ID).Error; err != nil {
			t.Fatalf("reload: %v", err)
		}
		return b
	}

	if w := pay(other); w.Code != http.StatusNotFound {
		t.Fatalf("another user's booking: want 404, got %d", w.Code)
	}
	if w := pay(owner); w.Code != http.StatusCreated {
		t.Fatalf("first pay: want 201, got %d: %s", w.Code, w.Body)
	}
	if w := pay(owner); w.Code != http.StatusOK {
		t.Fatalf("second pay should reuse the session: got %d", w.Code)
	}
	if len(snap.orderIDs) != 1 || snap.orderIDs[0] != bookingGatewayID(booking.ID, 0) {
		t.Fatalf("gateway calls = %v", snap.orderIDs)
	}
	if snap.finishes[0] != "http://shop.test/bookings" {
		t.Errorf("finish url = %q", snap.finishes[0])
	}

	// The payment page expires: the slot stays, and the next pay uses a new gateway id.
	if w := postNotification(t, hook, key, midtransNotification{
		OrderID: bookingGatewayID(booking.ID, 0), TransactionStatus: "expire", StatusCode: "407", GrossAmount: "85000.00",
	}); w.Code != http.StatusOK {
		t.Fatalf("expire: %d %s", w.Code, w.Body)
	}
	if b := reload(); b.Status != models.BookingConfirmed || b.PaymentAttempt != 1 || b.PaymentRedirectURL != "" {
		t.Fatalf("after expire: status %q attempt %d url %q", b.Status, b.PaymentAttempt, b.PaymentRedirectURL)
	}
	if w := pay(owner); w.Code != http.StatusCreated || snap.orderIDs[len(snap.orderIDs)-1] != bookingGatewayID(booking.ID, 1) {
		t.Fatalf("pay after expire: %d, gateway calls %v", w.Code, snap.orderIDs)
	}

	// A wrong amount is refused even when correctly signed.
	if w := postNotification(t, hook, key, midtransNotification{
		OrderID: bookingGatewayID(booking.ID, 1), TransactionStatus: "settlement", StatusCode: "200", GrossAmount: "1000.00",
	}); w.Code != http.StatusConflict {
		t.Fatalf("amount mismatch: want 409, got %d", w.Code)
	}
	settle := midtransNotification{
		OrderID: bookingGatewayID(booking.ID, 1), TransactionStatus: "settlement", StatusCode: "200", GrossAmount: "85000.00",
	}
	for i := 0; i < 2; i++ { // gateways retry
		if w := postNotification(t, hook, key, settle); w.Code != http.StatusOK {
			t.Fatalf("settlement %d: %d %s", i, w.Code, w.Body)
		}
	}
	paid := reload()
	if paid.PaidAt == nil {
		t.Fatal("paid_at was not recorded")
	}

	// A late expiry for the old attempt must not touch a paid booking.
	postNotification(t, hook, key, midtransNotification{
		OrderID: bookingGatewayID(booking.ID, 1), TransactionStatus: "expire", StatusCode: "407", GrossAmount: "85000.00",
	})
	if b := reload(); b.PaidAt == nil || b.PaymentAttempt != 1 {
		t.Errorf("late expiry changed a paid booking: paid %v attempt %d", b.PaidAt, b.PaymentAttempt)
	}

	if w := pay(owner); w.Code != http.StatusConflict {
		t.Errorf("paying a paid booking: want 409, got %d", w.Code)
	}
	if w := doJSON(r, http.MethodPost, "/bookings/"+booking.ID.String()+"/cancel", owner.ID.String(), nil); w.Code != http.StatusConflict {
		t.Errorf("cancelling a paid booking in the app: want 409, got %d", w.Code)
	}
	if b := reload(); b.Status != models.BookingConfirmed {
		t.Errorf("paid booking status = %q", b.Status)
	}
}
