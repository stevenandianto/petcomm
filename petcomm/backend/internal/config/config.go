package config

import (
	"os"

	"github.com/joho/godotenv"
)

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
}

func Load() *Config {
	// .env is optional; real values come from the environment in production.
	_ = godotenv.Load()

	return &Config{
		Port:              get("PORT", "8080"),
		DatabaseURL:       get("DATABASE_URL", "postgres://petcommerce:petcommerce@localhost:5432/petcommerce?sslmode=disable"),
		RedisURL:          get("REDIS_URL", "redis://localhost:6379/0"),
		JWTSecret:         get("JWT_SECRET", "dev-secret-change-me"),
		AllowedOrigins:    get("ALLOWED_ORIGINS", "http://localhost:3000"),
		MidtransServerKey: get("MIDTRANS_SERVER_KEY", ""),
		RajaOngkirKey:     get("RAJAONGKIR_KEY", ""),
		Env:               get("APP_ENV", "development"),
	}
}

func get(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
