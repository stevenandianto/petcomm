package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

// defaultJWTSecret is the development fallback. Validate rejects it in production
// so a deploy that forgets to set JWT_SECRET fails loudly instead of booting on a
// signing key that is public in this repository.
const defaultJWTSecret = "dev-secret-change-me"

const minJWTSecretLen = 32

type Config struct {
	Port           string
	DatabaseURL    string
	RedisURL       string
	JWTSecret      string
	AllowedOrigins string
	// Third-party integrations (PRD: Midtrans/Xendit, RajaOngkir/Biteship)
	MidtransServerKey string
	RajaOngkirKey     string
	Env               string
	// Admin bootstrap. Grants RoleAdmin out-of-band at boot so admin can never be
	// self-assigned through the public registration endpoint.
	AdminEmail    string
	AdminPassword string
	// TrustedProxies is a comma-separated list of CIDRs or IPs whose
	// X-Forwarded-For header may be believed. Empty means trust none and use the
	// socket's remote address, which is correct when nothing sits in front of the
	// API. Getting this wrong lets a client pick its own IP and walk straight past
	// the per-IP rate limiter.
	TrustedProxies string
	// Pet photo uploads (FR-1.2). Local disk for the MVP; needs a volume to survive
	// a container rebuild.
	UploadDir      string
	MaxUploadBytes int64
	// Payments (FR-4.1). MidtransProduction switches the Snap endpoint from sandbox
	// to live — getting this wrong means either test money in production or real
	// charges in staging.
	MidtransProduction bool
	// PaymentFinishURL is where the gateway returns the customer; the order id is
	// appended.
	PaymentFinishURL string
	// BookingFinishURL is where the gateway returns the customer after paying for a
	// booking.
	BookingFinishURL string
	// PaymentExpiryHours bounds how long an unpaid order holds stock. The gateway's
	// expiry notification is what triggers the restock, so this replaces a cron job.
	PaymentExpiryHours int
	// MidtransSnapURL overrides the Snap endpoint for local testing against a stub
	// gateway. Ignored when APP_ENV=production — an env var that can redirect real
	// payments to an arbitrary host is not something to leave reachable in prod.
	MidtransSnapURL string
}

func Load() *Config {
	// .env is optional; real values come from the environment in production.
	_ = godotenv.Load()

	cfg := &Config{
		Port:              get("PORT", "8080"),
		DatabaseURL:       get("DATABASE_URL", "postgres://petcommerce:petcommerce@localhost:5432/petcommerce?sslmode=disable"),
		RedisURL:          get("REDIS_URL", "redis://localhost:6379/0"),
		JWTSecret:         get("JWT_SECRET", defaultJWTSecret),
		AllowedOrigins:    get("ALLOWED_ORIGINS", "http://localhost:3000"),
		MidtransServerKey: get("MIDTRANS_SERVER_KEY", ""),
		RajaOngkirKey:     get("RAJAONGKIR_KEY", ""),
		Env:               get("APP_ENV", "development"),
		AdminEmail:        get("ADMIN_EMAIL", ""),
		AdminPassword:     get("ADMIN_PASSWORD", ""),
		TrustedProxies:    get("TRUSTED_PROXIES", ""),
		UploadDir:         get("UPLOAD_DIR", "./data/uploads"),
		MaxUploadBytes:    getInt64("MAX_UPLOAD_BYTES", 5<<20), // 5 MiB

		MidtransProduction: get("MIDTRANS_IS_PRODUCTION", "false") == "true",
		PaymentFinishURL:   get("PAYMENT_FINISH_URL", "http://localhost:3000/orders"),
		BookingFinishURL:   get("BOOKING_FINISH_URL", "http://localhost:3000/bookings"),
		PaymentExpiryHours: int(getInt64("PAYMENT_EXPIRY_HOURS", 24)),
	}

	if cfg.Env != "production" {
		cfg.MidtransSnapURL = get("MIDTRANS_SNAP_URL", "")
	}
	return cfg
}

func getInt64(key string, fallback int64) int64 {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}

// TrustedProxyList splits TrustedProxies into the form gin expects. A nil result
// tells gin to trust no proxy headers at all.
func (c *Config) TrustedProxyList() []string {
	if strings.TrimSpace(c.TrustedProxies) == "" {
		return nil
	}
	parts := strings.Split(c.TrustedProxies, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

// OriginList splits ALLOWED_ORIGINS, trimming whitespace. The previous inline
// strings.Split did not trim, so " http://x" silently failed to match.
func (c *Config) OriginList() []string {
	parts := strings.Split(c.AllowedOrigins, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// IsProduction reports whether this process is running with production guarantees.
func (c *Config) IsProduction() bool { return c.Env == "production" }

// Validate fails fast on configuration that is unsafe to serve real traffic with.
// Called at boot before anything binds a port.
func (c *Config) Validate() error {
	var errs []error

	if c.IsProduction() {
		if c.JWTSecret == defaultJWTSecret {
			errs = append(errs, errors.New("JWT_SECRET is still the development default; set a long random value"))
		}
		if len(c.JWTSecret) < minJWTSecretLen {
			errs = append(errs, fmt.Errorf("JWT_SECRET must be at least %d characters, got %d", minJWTSecretLen, len(c.JWTSecret)))
		}
		if c.MidtransServerKey == "" {
			errs = append(errs, errors.New("MIDTRANS_SERVER_KEY is required: payment webhooks cannot be verified without it"))
		}
	}

	// An admin bootstrap needs both halves or neither.
	if (c.AdminEmail == "") != (c.AdminPassword == "") {
		errs = append(errs, errors.New("ADMIN_EMAIL and ADMIN_PASSWORD must be set together"))
	}
	if c.AdminPassword != "" && len(c.AdminPassword) < 8 {
		errs = append(errs, errors.New("ADMIN_PASSWORD must be at least 8 characters"))
	}

	return errors.Join(errs...)
}

func get(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
