package services

import (
	"errors"
	"fmt"
	"strings"
)

// ShippingService wraps the courier-cost integration (PRD: RajaOngkir / Biteship).
//
// CalculateCost is still a local estimate, not a live quote — but it now fails on
// input it cannot price instead of returning a plausible-looking default, so a
// missing integration surfaces as an error at checkout rather than as a wrong charge
// on someone's card. Replace the body with a POST to RajaOngkir /cost or Biteship
// /rates; the signature and the error contract stay the same.
type ShippingService struct {
	APIKey string
}

func NewShippingService(apiKey string) *ShippingService {
	return &ShippingService{APIKey: apiKey}
}

var (
	ErrUnknownCourier = errors.New("unsupported courier")
	ErrUnknownCity    = errors.New("no shipping rate for destination")
)

// baseRatePerKg is the Jakarta-to-Jakarta rate per billed kilogram, matching the
// courier options in the checkout design (slide 36).
var baseRatePerKg = map[string]int64{
	"JNE REG":      9000,
	"JNE YES":      18000,
	"SiCepat BEST": 10000,
	"GoSend":       30000,
}

// zoneMultiplier scales the base rate by destination. PLACEHOLDER: these are coarse
// island-level bands, not a tariff table. They exist so distance affects price at all
// — the previous stub charged the same for Jakarta and Papua. Delete this entirely
// once the courier API is wired; do not extend it into a pricing engine.
var zoneMultiplier = map[string]float64{
	"jakarta":    1.0,
	"tangerang":  1.0,
	"bekasi":     1.0,
	"depok":      1.0,
	"bogor":      1.1,
	"bandung":    1.2,
	"semarang":   1.3,
	"yogyakarta": 1.3,
	"surabaya":   1.4,
	"malang":     1.4,
	"denpasar":   1.6,
	"bali":       1.6,
	"medan":      1.8,
	"palembang":  1.7,
	"makassar":   2.0,
	"manado":     2.2,
	"balikpapan": 2.0,
	"pontianak":  1.9,
	"jayapura":   3.0,
}

// GoSend is instant courier — same-city only.
const gosendCourier = "GoSend"

var gosendCities = map[string]bool{
	"jakarta": true, "tangerang": true, "bekasi": true, "depok": true,
	"bogor": true, "bandung": true, "surabaya": true, "denpasar": true,
}

// SupportedCouriers lists the couriers that can be offered at checkout for a given
// destination. The checkout UI needs this to build its courier list rather than
// hardcoding one.
func (s *ShippingService) SupportedCouriers(destCity string) []string {
	city := normaliseCity(destCity)
	out := make([]string, 0, len(baseRatePerKg))
	for _, name := range []string{"JNE REG", "JNE YES", "SiCepat BEST", gosendCourier} {
		if name == gosendCourier && !gosendCities[city] {
			continue
		}
		out = append(out, name)
	}
	return out
}

// CalculateCost returns the courier cost in IDR for a shipment of totalWeightGrams to
// destCity, or an error if the pair cannot be priced.
func (s *ShippingService) CalculateCost(courier, destCity string, totalWeightGrams int) (int64, error) {
	perKg, ok := baseRatePerKg[courier]
	if !ok {
		return 0, fmt.Errorf("%w: %q", ErrUnknownCourier, courier)
	}

	city := normaliseCity(destCity)
	multiplier, ok := zoneMultiplier[city]
	if !ok {
		return 0, fmt.Errorf("%w: %q", ErrUnknownCity, destCity)
	}
	if courier == gosendCourier && !gosendCities[city] {
		return 0, fmt.Errorf("%w: %s is not available in %q", ErrUnknownCourier, gosendCourier, destCity)
	}

	// Round up to the next kilogram, the way Indonesian couriers bill.
	kg := (totalWeightGrams + 999) / 1000
	if kg < 1 {
		kg = 1
	}

	// Round to the nearest 500 rupiah so quotes look like quotes.
	cost := float64(perKg*int64(kg)) * multiplier
	return int64((cost+250)/500) * 500, nil
}

func normaliseCity(city string) string {
	return strings.ToLower(strings.TrimSpace(city))
}
