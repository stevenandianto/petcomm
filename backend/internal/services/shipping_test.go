package services

import (
	"errors"
	"testing"
)

func TestCalculateCostRejectsUnpriceableInput(t *testing.T) {
	s := NewShippingService("")

	cases := []struct {
		name    string
		courier string
		city    string
		wantErr error
	}{
		{"unknown courier", "TIKI ONS", "Jakarta", ErrUnknownCourier},
		{"empty courier", "", "Jakarta", ErrUnknownCourier},
		{"unknown city", "JNE REG", "Atlantis", ErrUnknownCity},
		{"empty city", "JNE REG", "", ErrUnknownCity},
		{"gosend out of area", "GoSend", "Jayapura", ErrUnknownCourier},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			// Returning a plausible default here is what previously let checkout charge
			// a made-up shipping cost instead of surfacing a missing integration.
			cost, err := s.CalculateCost(tc.courier, tc.city, 1500)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("want error %v, got %v", tc.wantErr, err)
			}
			if cost != 0 {
				t.Errorf("want zero cost alongside an error, got %d", cost)
			}
		})
	}
}

func TestCalculateCostBillsByRoundedUpKilogram(t *testing.T) {
	s := NewShippingService("")

	// JNE REG to Jakarta is 9000/kg at multiplier 1.0.
	cases := map[int]int64{
		1:    9000,  // any weight bills at least 1 kg
		999:  9000,  // rounds up
		1000: 9000,  // exactly 1 kg
		1001: 18000, // spills into a second kg
		2000: 18000,
		5000: 45000,
	}

	for grams, want := range cases {
		got, err := s.CalculateCost("JNE REG", "Jakarta", grams)
		if err != nil {
			t.Fatalf("%d g: unexpected error %v", grams, err)
		}
		if got != want {
			t.Errorf("%d g: got %d, want %d", grams, got, want)
		}
	}
}

func TestCalculateCostVariesByDestination(t *testing.T) {
	s := NewShippingService("")

	jakarta, err := s.CalculateCost("JNE REG", "Jakarta", 1500)
	if err != nil {
		t.Fatalf("jakarta: %v", err)
	}
	jayapura, err := s.CalculateCost("JNE REG", "Jayapura", 1500)
	if err != nil {
		t.Fatalf("jayapura: %v", err)
	}

	// The previous implementation ignored the destination entirely and charged the
	// same for both.
	if jayapura <= jakarta {
		t.Errorf("expected Jayapura (%d) to cost more than Jakarta (%d)", jayapura, jakarta)
	}
}

func TestCalculateCostIsCaseAndSpaceInsensitiveOnCity(t *testing.T) {
	s := NewShippingService("")

	want, err := s.CalculateCost("JNE REG", "Surabaya", 1500)
	if err != nil {
		t.Fatalf("baseline: %v", err)
	}

	for _, city := range []string{"surabaya", "SURABAYA", "  Surabaya  "} {
		got, err := s.CalculateCost("JNE REG", city, 1500)
		if err != nil {
			t.Errorf("%q: unexpected error %v", city, err)
			continue
		}
		if got != want {
			t.Errorf("%q: got %d, want %d", city, got, want)
		}
	}
}

func TestSupportedCouriersExcludesInstantOutsideItsArea(t *testing.T) {
	s := NewShippingService("")

	inArea := s.SupportedCouriers("Jakarta")
	if !contains(inArea, "GoSend") {
		t.Errorf("want GoSend offered in Jakarta, got %v", inArea)
	}

	outOfArea := s.SupportedCouriers("Jayapura")
	if contains(outOfArea, "GoSend") {
		t.Errorf("GoSend is instant same-city and must not be offered in Jayapura, got %v", outOfArea)
	}

	// Whatever is offered must actually be priceable, or checkout would show an option
	// that fails on submit.
	for _, courier := range inArea {
		if _, err := s.CalculateCost(courier, "Jakarta", 1500); err != nil {
			t.Errorf("offered courier %q cannot be priced: %v", courier, err)
		}
	}
}

func TestQuotesPricesEveryServiceableCourier(t *testing.T) {
	s := NewShippingService("")

	quotes, err := s.Quotes("Jakarta", 1500)
	if err != nil {
		t.Fatalf("Quotes: %v", err)
	}
	if len(quotes) != 4 {
		t.Fatalf("want 4 options in Jakarta, got %d: %+v", len(quotes), quotes)
	}

	for _, q := range quotes {
		if q.Cost <= 0 {
			t.Errorf("%s: cost must be positive, got %d", q.Courier, q.Cost)
		}
		// The ETA is what the checkout shows beside the price; an empty one would
		// render as a blank line.
		if q.ETA == "" {
			t.Errorf("%s: missing ETA", q.Courier)
		}
		// A quote must agree with what checkout will actually charge, or the user is
		// shown one number and billed another.
		want, err := s.CalculateCost(q.Courier, "Jakarta", 1500)
		if err != nil {
			t.Errorf("%s: quoted but not priceable: %v", q.Courier, err)
			continue
		}
		if q.Cost != want {
			t.Errorf("%s: quoted %d but CalculateCost says %d", q.Courier, q.Cost, want)
		}
	}
}

func TestQuotesOmitsInstantOutsideItsArea(t *testing.T) {
	s := NewShippingService("")

	quotes, err := s.Quotes("Jayapura", 1500)
	if err != nil {
		t.Fatalf("Quotes: %v", err)
	}
	if len(quotes) == 0 {
		t.Fatal("Jayapura should still have options")
	}
	for _, q := range quotes {
		if q.Courier == "GoSend" {
			t.Error("GoSend is same-city instant and must not be quoted for Jayapura")
		}
	}
}

func TestQuotesRejectsUnserviceableCity(t *testing.T) {
	s := NewShippingService("")

	// An empty list would look like a bug to the caller; the error lets the handler
	// explain itself and offer the cities it does serve.
	if _, err := s.Quotes("Atlantis", 1500); !errors.Is(err, ErrUnknownCity) {
		t.Fatalf("want ErrUnknownCity, got %v", err)
	}
}

func TestCitiesAreSortedAndPriceable(t *testing.T) {
	s := NewShippingService("")

	cities := s.Cities()
	if len(cities) == 0 {
		t.Fatal("no cities returned")
	}
	for i := 1; i < len(cities); i++ {
		if cities[i-1] > cities[i] {
			t.Errorf("cities are not sorted: %q before %q", cities[i-1], cities[i])
		}
	}
	// Offering a city the address form cannot then use would be a trap.
	for _, city := range cities {
		if _, err := s.CalculateCost("JNE REG", city, 1000); err != nil {
			t.Errorf("offered city %q cannot be priced: %v", city, err)
		}
	}
}

func contains(haystack []string, needle string) bool {
	for _, s := range haystack {
		if s == needle {
			return true
		}
	}
	return false
}
