package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

// knownSignature is sha512("ORDER-1" + "200" + "10000.00" + "testserverkey"),
// computed independently of this package:
//
//	printf '%s' "ORDER-120010000.00testserverkey" | openssl dgst -sha512 -hex
//
// It pins the exact concatenation order Midtrans specifies. A test that recomputed
// the hash with the same code it is testing would pass even if the order were wrong.
const knownSignature = "a73b2cd17b0a6de8c507d13b626e73fe0047c2ee2795211dff257b5b0c79019641d1935ceb57c7ae8465e7da7142c35516d3302b0041ee286ff47951e1b1c90b"

func TestNotificationSignature(t *testing.T) {
	notif := midtransNotification{
		OrderID:     "ORDER-1",
		StatusCode:  "200",
		GrossAmount: "10000.00",
	}

	if got := notif.signature("testserverkey"); got != knownSignature {
		t.Errorf("signature mismatch\n got: %s\nwant: %s", got, knownSignature)
	}

	// Every input must affect the digest — otherwise an attacker could vary the
	// unhashed field freely.
	t.Run("every field is covered", func(t *testing.T) {
		mutations := map[string]midtransNotification{
			"order id":     {OrderID: "ORDER-2", StatusCode: "200", GrossAmount: "10000.00"},
			"status code":  {OrderID: "ORDER-1", StatusCode: "201", GrossAmount: "10000.00"},
			"gross amount": {OrderID: "ORDER-1", StatusCode: "200", GrossAmount: "99000.00"},
		}
		for field, m := range mutations {
			if m.signature("testserverkey") == knownSignature {
				t.Errorf("changing %s did not change the signature", field)
			}
		}
		if notif.signature("otherkey") == knownSignature {
			t.Error("changing the server key did not change the signature")
		}
	})
}

// newWebhookRouter builds a router around a PaymentHandler with a nil DB. Every case
// below aborts before touching the database, which is the point: an unverified
// notification must never reach a query.
func newWebhookRouter(serverKey string) (*gin.Engine, *PaymentHandler) {
	gin.SetMode(gin.TestMode)
	h := &PaymentHandler{DB: nil, ServerKey: serverKey}
	r := gin.New()
	r.POST("/webhook", h.Webhook)
	return r, h
}

func postJSON(t *testing.T, r *gin.Engine, body any) *httptest.ResponseRecorder {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/webhook", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestWebhookRefusesWhenServerKeyMissing(t *testing.T) {
	r, _ := newWebhookRouter("")

	w := postJSON(t, r, midtransNotification{
		OrderID:           "ORDER-1",
		StatusCode:        "200",
		GrossAmount:       "10000.00",
		TransactionStatus: "settlement",
		SignatureKey:      knownSignature,
	})

	// Falling open here would let anyone mark orders paid on any deployment that
	// forgot to configure the gateway.
	if w.Code != http.StatusServiceUnavailable {
		t.Errorf("want 503 when MIDTRANS_SERVER_KEY is unset, got %d: %s", w.Code, w.Body)
	}
}

func TestWebhookRejectsForgedSignature(t *testing.T) {
	r, _ := newWebhookRouter("testserverkey")

	cases := map[string]string{
		"empty":            "",
		"wrong hex":        "deadbeef",
		"right length":     "0" + knownSignature[1:],
		"other server key": "b" + knownSignature[1:],
	}

	for name, sig := range cases {
		t.Run(name, func(t *testing.T) {
			w := postJSON(t, r, midtransNotification{
				OrderID:           "ORDER-1",
				StatusCode:        "200",
				GrossAmount:       "10000.00",
				TransactionStatus: "settlement",
				SignatureKey:      sig,
			})
			if w.Code != http.StatusUnauthorized {
				t.Errorf("want 401 for %s signature, got %d: %s", name, w.Code, w.Body)
			}
		})
	}
}

func TestWebhookRejectsMalformedPayload(t *testing.T) {
	r, _ := newWebhookRouter("testserverkey")

	req := httptest.NewRequest(http.MethodPost, "/webhook", bytes.NewReader([]byte("not json")))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Errorf("want 400 for malformed payload, got %d: %s", w.Code, w.Body)
	}
}

// testOrderID stands in for a real order: the gateway's order_id is our order UUID,
// so anything that is not a UUID is rejected before the status is even considered.
const testOrderID = "3f1b9c7e-5a42-4d18-9e6f-2c8ab0d71e35"

// signed fills in the SignatureKey the gateway would have sent. Safe to derive here
// because TestNotificationSignature pins the formula against an externally computed
// fixture; if the concatenation were wrong, that test fails first.
func signed(serverKey string, n midtransNotification) midtransNotification {
	n.SignatureKey = n.signature(serverKey)
	return n
}

// A valid signature on an unrecognised transaction_status must be acknowledged and
// ignored — not treated as payment. This path also stops before the database.
func TestWebhookIgnoresUnknownStatus(t *testing.T) {
	r, _ := newWebhookRouter("testserverkey")

	w := postJSON(t, r, signed("testserverkey", midtransNotification{
		OrderID:           testOrderID,
		StatusCode:        "200",
		GrossAmount:       "10000.00",
		TransactionStatus: "refund",
	}))

	if w.Code != http.StatusOK {
		t.Errorf("want 200, got %d: %s", w.Code, w.Body)
	}
	var body map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if body["ignored"] != "refund" {
		t.Errorf("want ignored=refund, got %v", body)
	}
}

// A card capture still under fraud review is not settled money.
func TestWebhookIgnoresFraudChallenge(t *testing.T) {
	r, _ := newWebhookRouter("testserverkey")

	w := postJSON(t, r, signed("testserverkey", midtransNotification{
		OrderID:           testOrderID,
		StatusCode:        "200",
		GrossAmount:       "10000.00",
		TransactionStatus: "capture",
		FraudStatus:       "challenge",
	}))

	if w.Code != http.StatusOK {
		t.Errorf("want 200, got %d: %s", w.Code, w.Body)
	}
	if !bytes.Contains(w.Body.Bytes(), []byte("challenge")) {
		t.Errorf("want the response to name the fraud status, got %s", w.Body)
	}
}

// A correctly signed notification whose order_id is not one of our UUIDs is still
// rejected. The signature proves provenance, not that the reference is meaningful.
func TestWebhookRejectsNonUUIDOrderID(t *testing.T) {
	r, _ := newWebhookRouter("testserverkey")

	w := postJSON(t, r, signed("testserverkey", midtransNotification{
		OrderID:           "ORDER-1",
		StatusCode:        "200",
		GrossAmount:       "10000.00",
		TransactionStatus: "settlement",
	}))

	if w.Code != http.StatusBadRequest {
		t.Errorf("want 400 for a non-UUID order id, got %d: %s", w.Code, w.Body)
	}
}

func TestParseGrossAmount(t *testing.T) {
	ok := map[string]int64{
		"10000.00": 10000,
		"320000":   320000,
		" 78000.0": 78000,
		"0.00":     0,
		// Midtrans sends 2 decimal places; rounding must not truncate downward.
		"9999.99": 10000,
	}
	for in, want := range ok {
		got, err := parseGrossAmount(in)
		if err != nil {
			t.Errorf("parseGrossAmount(%q): unexpected error %v", in, err)
			continue
		}
		if got != want {
			t.Errorf("parseGrossAmount(%q) = %d, want %d", in, got, want)
		}
	}

	for _, in := range []string{"", "abc", "10,000.00"} {
		if _, err := parseGrossAmount(in); err == nil {
			t.Errorf("parseGrossAmount(%q): want error, got nil", in)
		}
	}
}
