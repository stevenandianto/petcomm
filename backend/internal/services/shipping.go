package services

import (
	"errors"
	"fmt"
	"sort"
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

// Courier describes one shipping option. The ETA is the carrier's published service
// level, not something computed — those are facts about the service, unlike the
// zone multiplier below.
type Courier struct {
	// Name is the key used in the API and stored on the order.
	Name      string `json:"courier"`
	RatePerKg int64  `json:"-"`
	ETA       string `json:"eta"`
}

// couriers are the options in the checkout design (slide 36), in display order.
// Rates are Jakarta-to-Jakarta per billed kilogram.
var couriers = []Courier{
	{Name: "JNE REG", RatePerKg: 9000, ETA: "2–3 hari"},
	{Name: "JNE YES", RatePerKg: 18000, ETA: "Sampai besok"},
	{Name: "SiCepat BEST", RatePerKg: 10000, ETA: "1–2 hari"},
	{Name: gosendCourier, RatePerKg: 30000, ETA: "Maks. 90 menit"},
}

func courierByName(name string) (Courier, bool) {
	for _, c := range couriers {
		if c.Name == name {
			return c, true
		}
	}
	return Courier{}, false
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
	out := make([]string, 0, len(couriers))
	for _, c := range couriers {
		if c.Name == gosendCourier && !gosendCities[city] {
			continue
		}
		out = append(out, c.Name)
	}
	return out
}

// Quote is one priced shipping option for a specific destination and weight.
type Quote struct {
	Courier string `json:"courier"`
	Cost    int64  `json:"cost"`
	ETA     string `json:"eta"`
}

// Quotes prices every courier that serves destCity. The checkout page needs this to
// show options before an order exists; previously CalculateCost was only reachable
// from inside checkout, so the UI had no way to display a price the user was about
// to be charged.
//
// An unserviceable destination is an error, not an empty list: silently offering
// nothing looks like a bug to the user.
func (s *ShippingService) Quotes(destCity string, totalWeightGrams int) ([]Quote, error) {
	if _, ok := zoneMultiplier[normaliseCity(destCity)]; !ok {
		return nil, fmt.Errorf("%w: %q", ErrUnknownCity, destCity)
	}

	quotes := make([]Quote, 0, len(couriers))
	for _, c := range couriers {
		cost, err := s.CalculateCost(c.Name, destCity, totalWeightGrams)
		if err != nil {
			// Not available for this destination (GoSend outside its area).
			continue
		}
		quotes = append(quotes, Quote{Courier: c.Name, Cost: cost, ETA: c.ETA})
	}
	return quotes, nil
}

// Cities lists the destinations that can be priced, so the address form can offer
// them instead of letting someone type a city checkout will later reject.
func (s *ShippingService) Cities() []string {
	out := make([]string, 0, len(zoneMultiplier))
	for city := range zoneMultiplier {
		out = append(out, city)
	}
	sort.Strings(out)
	return out
}

// CalculateCost returns the courier cost in IDR for a shipment of totalWeightGrams to
// destCity, or an error if the pair cannot be priced.
func (s *ShippingService) CalculateCost(courier, destCity string, totalWeightGrams int) (int64, error) {
	c, ok := courierByName(courier)
	if !ok {
		return 0, fmt.Errorf("%w: %q", ErrUnknownCourier, courier)
	}
	perKg := c.RatePerKg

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
