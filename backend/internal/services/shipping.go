package services

// ShippingService wraps the courier-cost integration (PRD: RajaOngkir / Biteship).
// The stub returns a weight-based estimate so the app is runnable without an API
// key; swap CalculateCost's body for a real HTTP call in production.
type ShippingService struct {
	APIKey string
}

func NewShippingService(apiKey string) *ShippingService {
	return &ShippingService{APIKey: apiKey}
}

// CalculateCost returns the courier cost in IDR for a shipment of totalWeightGrams
// to destCity. Real implementation: POST to RajaOngkir /cost or Biteship /rates.
func (s *ShippingService) CalculateCost(courier, destCity string, totalWeightGrams int) (int64, error) {
	// Round up to the next kilogram, the way Indonesian couriers bill.
	kg := (totalWeightGrams + 999) / 1000
	if kg < 1 {
		kg = 1
	}

	base := map[string]int64{
		"JNE REG":      9000,
		"JNE YES":      18000,
		"SiCepat BEST": 10000,
		"GoSend":       30000,
	}
	perKg, ok := base[courier]
	if !ok {
		perKg = 12000 // default flat estimate
	}
	return perKg * int64(kg), nil
}
