package config

import (
	"errors"
	"fmt"
	"os"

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
}

func Load() *Config {
	// .env is optional; real values come from the environment in production.
	_ = godotenv.Load()

	return &Config{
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
	}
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
