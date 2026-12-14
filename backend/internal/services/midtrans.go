package services

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

// This is the only outbound HTTP call in the codebase. Before it, checkout returned
// the string "create Midtrans/Xendit charge with order.id as external_id" in place of
// a payment session, so nothing could take money.
//
// Snap is used rather than the Core API on purpose: Midtrans hosts the payment page,
// so card details never touch this service and no PCI surface is added here. The
// consequence is that the method picker in design slide 37 is Midtrans's page, not
// ours — building our own would mean per-method Core API charges and handling card
// data.

const (
	snapSandboxURL    = "https://app.sandbox.midtrans.com/snap/v1/transactions"
	snapProductionURL = "https://app.midtrans.com/snap/v1/transactions"
)

var (
	ErrPaymentNotConfigured = errors.New("payment gateway is not configured")
	// ErrPaymentRejected means the gateway understood the request and refused it —
	// distinct from a transport failure, because retrying will not help.
	ErrPaymentRejected = errors.New("payment gateway rejected the request")
)

// PaymentService creates Snap transactions.
type PaymentService struct {
	ServerKey string
	// BaseURL is overridden in tests. Empty selects sandbox or production from
	// Production.
	BaseURL    string
	Production bool
	// FinishURLBase is where Midtrans returns the customer, e.g.
	// "http://localhost:3000/orders". The order id is appended.
	FinishURLBase string
	// ExpiryHours after which an unpaid transaction expires. Midtrans then sends an
	// "expire" notification, which the webhook already handles by restocking — so
	// this is what stops abandoned checkouts holding inventory forever, without a
	// scheduled job.
	ExpiryHours int

	HTTP *http.Client
}

func NewPaymentService(serverKey string, production bool, finishURLBase string, expiryHours int) *PaymentService {
	return &PaymentService{
		ServerKey:     serverKey,
		Production:    production,
		FinishURLBase: finishURLBase,
		ExpiryHours:   expiryHours,
		HTTP: &http.Client{
			// A gateway that never answers must not hold a request open forever.
			// Without this the default client waits indefinitely.
			Timeout: 15 * time.Second,
		},
	}
}

func (s *PaymentService) Configured() bool { return s != nil && s.ServerKey != "" }

func (s *PaymentService) endpoint() string {
	if s.BaseURL != "" {
		return s.BaseURL
	}
	if s.Production {
		return snapProductionURL
	}
	return snapSandboxURL
}

// PaymentItem is one line Midtrans shows on its payment page.
type PaymentItem struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Price    int64  `json:"price"`
	Quantity int    `json:"quantity"`
}

// PaymentRequest is what a caller supplies; the wire format is built from it.
type PaymentRequest struct {
	OrderID       string
	GrossAmount   int64
	Items         []PaymentItem
	CustomerName  string
	CustomerEmail string
	CustomerPhone string
	// FinishURL overrides FinishURLBase + "/" + OrderID, for payments that return
	// somewhere other than an order page.
	FinishURL string
}

// PaymentSession is the result: where to send the customer.
type PaymentSession struct {
	Token       string `json:"token"`
	RedirectURL string `json:"redirectUrl"`
}

type snapRequest struct {
	TransactionDetails struct {
		OrderID     string `json:"order_id"`
		GrossAmount int64  `json:"gross_amount"`
	} `json:"transaction_details"`
	ItemDetails     []PaymentItem `json:"item_details"`
	CustomerDetails struct {
		FirstName string `json:"first_name"`
		Email     string `json:"email,omitempty"`
		Phone     string `json:"phone,omitempty"`
	} `json:"customer_details"`
	Expiry *struct {
		Unit     string `json:"unit"`
		Duration int    `json:"duration"`
	} `json:"expiry,omitempty"`
	Callbacks *struct {
		Finish string `json:"finish"`
	} `json:"callbacks,omitempty"`
}

type snapResponse struct {
	Token         string   `json:"token"`
	RedirectURL   string   `json:"redirect_url"`
	ErrorMessages []string `json:"error_messages"`
}

// CreateSession asks Midtrans for a payment page for an order.
func (s *PaymentService) CreateSession(ctx context.Context, req PaymentRequest) (*PaymentSession, error) {
	if !s.Configured() {
		return nil, ErrPaymentNotConfigured
	}

	// Midtrans rejects a request whose item_details do not sum to gross_amount, and
	// the error it returns is unhelpfully generic. Checking here turns a confusing
	// gateway rejection into a clear internal failure.
	var itemsTotal int64
	for _, item := range req.Items {
		itemsTotal += item.Price * int64(item.Quantity)
	}
	if itemsTotal != req.GrossAmount {
		return nil, fmt.Errorf(
			"%w: item details total %d but gross amount is %d",
			ErrPaymentRejected, itemsTotal, req.GrossAmount,
		)
	}

	var body snapRequest
	body.TransactionDetails.OrderID = req.OrderID
	body.TransactionDetails.GrossAmount = req.GrossAmount
	body.ItemDetails = req.Items
	body.CustomerDetails.FirstName = req.CustomerName
	body.CustomerDetails.Email = req.CustomerEmail
	body.CustomerDetails.Phone = req.CustomerPhone

	if s.ExpiryHours > 0 {
		body.Expiry = &struct {
			Unit     string `json:"unit"`
			Duration int    `json:"duration"`
		}{Unit: "hours", Duration: s.ExpiryHours}
	}
	finish := req.FinishURL
	if finish == "" && s.FinishURLBase != "" {
		finish = s.FinishURLBase + "/" + req.OrderID
	}
	if finish != "" {
		body.Callbacks = &struct {
			Finish string `json:"finish"`
		}{Finish: finish}
	}

	payload, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, s.endpoint(), bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	// Midtrans uses HTTP Basic with the server key as the username and an empty
	// password.
	httpReq.Header.Set("Authorization", "Basic "+
		base64.StdEncoding.EncodeToString([]byte(s.ServerKey+":")))

	res, err := s.HTTP.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("payment gateway unreachable: %w", err)
	}
	defer res.Body.Close()

	// Cap the read: a misbehaving or spoofed endpoint should not be able to exhaust
	// memory here.
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("reading gateway response: %w", err)
	}

	var parsed snapResponse
	// Decode errors are reported below along with the status, since a non-JSON body
	// is itself diagnostic.
	_ = json.Unmarshal(raw, &parsed)

	if res.StatusCode < 200 || res.StatusCode >= 300 {
		if len(parsed.ErrorMessages) > 0 {
			return nil, fmt.Errorf("%w: %v", ErrPaymentRejected, parsed.ErrorMessages)
		}
		return nil, fmt.Errorf("%w: status %d", ErrPaymentRejected, res.StatusCode)
	}
	if parsed.Token == "" || parsed.RedirectURL == "" {
		return nil, fmt.Errorf("%w: response had no token or redirect url", ErrPaymentRejected)
	}

	return &PaymentSession{Token: parsed.Token, RedirectURL: parsed.RedirectURL}, nil
}
