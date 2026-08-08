package services

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// These tests stand in for a sandbox account. They prove the request we build and the
// responses we handle are correct; they cannot prove Midtrans accepts it. That needs a
// real key.

func validRequest() PaymentRequest {
	return PaymentRequest{
		OrderID:     "3f1b9c7e-5a42-4d18-9e6f-2c8ab0d71e35",
		GrossAmount: 96000,
		Items: []PaymentItem{
			{ID: "p1", Name: "Salmon & Tuna Pâté", Price: 78000, Quantity: 1},
			{ID: "shipping", Name: "Shipping · JNE REG", Price: 18000, Quantity: 1},
		},
		CustomerName:  "Andini P",
		CustomerEmail: "andini@example.test",
		CustomerPhone: "+628123344556",
	}
}

// fakeSnap returns a server that records the request it received.
func fakeSnap(t *testing.T, status int, response string) (*httptest.Server, *snapRequest, *http.Header) {
	t.Helper()
	var captured snapRequest
	var headers http.Header

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		headers = r.Header.Clone()
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &captured)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = w.Write([]byte(response))
	}))
	t.Cleanup(srv.Close)

	return srv, &captured, &headers
}

func newService(baseURL string) *PaymentService {
	s := NewPaymentService("SB-Mid-server-testkey", false, "http://localhost:3000/orders", 24)
	s.BaseURL = baseURL
	return s
}

func TestCreateSessionBuildsTheRequestMidtransExpects(t *testing.T) {
	srv, captured, headers := fakeSnap(t, http.StatusCreated,
		`{"token":"tok-123","redirect_url":"https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-123"}`)

	s := newService(srv.URL)
	session, err := s.CreateSession(context.Background(), validRequest())
	if err != nil {
		t.Fatalf("CreateSession: %v", err)
	}

	if session.Token != "tok-123" {
		t.Errorf("token = %q", session.Token)
	}
	if !strings.Contains(session.RedirectURL, "tok-123") {
		t.Errorf("redirect url = %q", session.RedirectURL)
	}

	// order_id must be the order's UUID unchanged: the webhook resolves notifications
	// by parsing it back into a uuid, so any prefix or suffix breaks payment
	// confirmation entirely.
	if captured.TransactionDetails.OrderID != validRequest().OrderID {
		t.Errorf("order_id = %q, want the bare order uuid", captured.TransactionDetails.OrderID)
	}
	if captured.TransactionDetails.GrossAmount != 96000 {
		t.Errorf("gross_amount = %d", captured.TransactionDetails.GrossAmount)
	}
	if len(captured.ItemDetails) != 2 {
		t.Fatalf("item_details has %d entries, want 2 (goods + shipping)", len(captured.ItemDetails))
	}

	// Basic auth: server key as username, empty password.
	want := "Basic " + base64.StdEncoding.EncodeToString([]byte("SB-Mid-server-testkey:"))
	if got := headers.Get("Authorization"); got != want {
		t.Errorf("Authorization = %q, want %q", got, want)
	}

	// Expiry is what makes the gateway send the "expire" notification that restocks
	// an abandoned order; without it stock is held indefinitely.
	if captured.Expiry == nil || captured.Expiry.Duration != 24 || captured.Expiry.Unit != "hours" {
		t.Errorf("expiry = %+v, want 24 hours", captured.Expiry)
	}

	if captured.Callbacks == nil ||
		captured.Callbacks.Finish != "http://localhost:3000/orders/"+validRequest().OrderID {
		t.Errorf("finish callback = %+v", captured.Callbacks)
	}
}

// Midtrans refuses a request whose item_details do not sum to gross_amount, with an
// opaque message. Catching it here means the shipping line can never be silently
// dropped from the payment page.
func TestCreateSessionRejectsMismatchedTotals(t *testing.T) {
	srv, _, _ := fakeSnap(t, http.StatusCreated, `{"token":"t","redirect_url":"u"}`)
	s := newService(srv.URL)

	req := validRequest()
	req.Items = req.Items[:1] // drop shipping, so items total 78000 against 96000

	_, err := s.CreateSession(context.Background(), req)
	if !errors.Is(err, ErrPaymentRejected) {
		t.Fatalf("want ErrPaymentRejected, got %v", err)
	}
	if !strings.Contains(err.Error(), "78000") || !strings.Contains(err.Error(), "96000") {
		t.Errorf("error should name both totals, got: %v", err)
	}
}

func TestCreateSessionSurfacesGatewayErrors(t *testing.T) {
	srv, _, _ := fakeSnap(t, http.StatusBadRequest,
		`{"error_messages":["transaction_details.order_id has already been taken"]}`)

	s := newService(srv.URL)
	_, err := s.CreateSession(context.Background(), validRequest())
	if !errors.Is(err, ErrPaymentRejected) {
		t.Fatalf("want ErrPaymentRejected, got %v", err)
	}
	if !strings.Contains(err.Error(), "already been taken") {
		t.Errorf("gateway's own message should survive, got: %v", err)
	}
}

// A 200 with no token is not success. Treating it as one would hand the user a blank
// redirect.
func TestCreateSessionRejectsEmptySuccess(t *testing.T) {
	for _, body := range []string{`{}`, `{"token":"t"}`, `{"redirect_url":"u"}`, `not json`} {
		srv, _, _ := fakeSnap(t, http.StatusOK, body)
		s := newService(srv.URL)
		if _, err := s.CreateSession(context.Background(), validRequest()); !errors.Is(err, ErrPaymentRejected) {
			t.Errorf("body %q: want ErrPaymentRejected, got %v", body, err)
		}
	}
}

func TestCreateSessionWithoutKeyIsNotConfigured(t *testing.T) {
	s := NewPaymentService("", false, "", 24)
	if s.Configured() {
		t.Error("a service with no key must not report itself configured")
	}
	if _, err := s.CreateSession(context.Background(), validRequest()); !errors.Is(err, ErrPaymentNotConfigured) {
		t.Errorf("want ErrPaymentNotConfigured, got %v", err)
	}
}

// hangingServer accepts a request and never answers it.
//
// The handler waits on a channel the test closes, not on r.Context(): a client-side
// timeout closes the connection but does not reliably cancel the server's request
// context, and httptest's Close waits for outstanding handlers — so blocking on the
// context alone deadlocks the test rather than the code under test.
func hangingServer(t *testing.T) *httptest.Server {
	t.Helper()
	release := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-release:
		case <-r.Context().Done():
		}
	}))
	t.Cleanup(func() {
		close(release)
		srv.Close()
	})
	return srv
}

// A gateway that accepts the connection and then never answers must not hold the
// request open. Go's default client has no timeout at all.
func TestCreateSessionTimesOut(t *testing.T) {
	srv := hangingServer(t)

	s := newService(srv.URL)
	s.HTTP = &http.Client{Timeout: 150 * time.Millisecond}

	start := time.Now()
	_, err := s.CreateSession(context.Background(), validRequest())
	if err == nil {
		t.Fatal("want a timeout error")
	}
	if elapsed := time.Since(start); elapsed > 3*time.Second {
		t.Errorf("took %v — the client timeout is not being applied", elapsed)
	}
	// A transport failure is retryable, so it must NOT look like a rejection.
	if errors.Is(err, ErrPaymentRejected) {
		t.Error("a timeout must not be reported as a gateway rejection")
	}
}

// Cancelling the caller's context must abandon the call, so a browser navigating away
// does not leave the request running.
func TestCreateSessionHonoursContextCancellation(t *testing.T) {
	srv := hangingServer(t)

	s := newService(srv.URL)
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()

	if _, err := s.CreateSession(ctx, validRequest()); err == nil {
		t.Fatal("want an error when the context expires")
	}
}

func TestEndpointSelectsSandboxUnlessProduction(t *testing.T) {
	sandbox := NewPaymentService("k", false, "", 24)
	if sandbox.endpoint() != snapSandboxURL {
		t.Errorf("non-production should use sandbox, got %q", sandbox.endpoint())
	}

	live := NewPaymentService("k", true, "", 24)
	if live.endpoint() != snapProductionURL {
		t.Errorf("production should use the live endpoint, got %q", live.endpoint())
	}

	// The two must never be the same string, or the production flag would be
	// meaningless.
	if snapSandboxURL == snapProductionURL {
		t.Error("sandbox and production endpoints are identical")
	}
}
