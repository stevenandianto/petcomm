package config

import (
	"strings"
	"testing"
)

func TestValidateAllowsDevelopmentDefaults(t *testing.T) {
	// Local development must stay frictionless: the same config that fails in
	// production is fine here.
	cfg := &Config{Env: "development", JWTSecret: defaultJWTSecret}
	if err := cfg.Validate(); err != nil {
		t.Errorf("development config should validate, got: %v", err)
	}
}

func TestValidateRejectsDefaultSecretInProduction(t *testing.T) {
	cfg := &Config{
		Env:               "production",
		JWTSecret:         defaultJWTSecret,
		MidtransServerKey: "SB-Mid-server-example",
	}

	err := cfg.Validate()
	if err == nil {
		t.Fatal("production must not boot on the development signing key")
	}
	if !strings.Contains(err.Error(), "JWT_SECRET") {
		t.Errorf("error should name JWT_SECRET, got: %v", err)
	}
}

func TestValidateRejectsShortSecretInProduction(t *testing.T) {
	cfg := &Config{
		Env:               "production",
		JWTSecret:         "short",
		MidtransServerKey: "SB-Mid-server-example",
	}

	err := cfg.Validate()
	if err == nil {
		t.Fatal("want error for a secret below the minimum length")
	}
	if !strings.Contains(err.Error(), "at least") {
		t.Errorf("error should explain the length requirement, got: %v", err)
	}
}

func TestValidateRequiresMidtransKeyInProduction(t *testing.T) {
	cfg := &Config{
		Env:       "production",
		JWTSecret: strings.Repeat("x", minJWTSecretLen),
	}

	err := cfg.Validate()
	if err == nil {
		t.Fatal("production without a Midtrans key cannot verify webhooks")
	}
	if !strings.Contains(err.Error(), "MIDTRANS_SERVER_KEY") {
		t.Errorf("error should name MIDTRANS_SERVER_KEY, got: %v", err)
	}
}

func TestValidateAcceptsProperProductionConfig(t *testing.T) {
	cfg := &Config{
		Env:               "production",
		JWTSecret:         strings.Repeat("x", minJWTSecretLen),
		MidtransServerKey: "SB-Mid-server-example",
	}
	if err := cfg.Validate(); err != nil {
		t.Errorf("want valid, got: %v", err)
	}
}

func TestValidateAdminBootstrapNeedsBothHalves(t *testing.T) {
	base := func() *Config {
		return &Config{Env: "development", JWTSecret: defaultJWTSecret}
	}

	t.Run("email without password", func(t *testing.T) {
		cfg := base()
		cfg.AdminEmail = "admin@petcommerce.id"
		if err := cfg.Validate(); err == nil {
			t.Error("want error when ADMIN_PASSWORD is missing")
		}
	})

	t.Run("password without email", func(t *testing.T) {
		cfg := base()
		cfg.AdminPassword = "supersecret"
		if err := cfg.Validate(); err == nil {
			t.Error("want error when ADMIN_EMAIL is missing")
		}
	})

	t.Run("weak admin password", func(t *testing.T) {
		cfg := base()
		cfg.AdminEmail = "admin@petcommerce.id"
		cfg.AdminPassword = "short"
		if err := cfg.Validate(); err == nil {
			t.Error("want error for an admin password under 8 characters")
		}
	})

	t.Run("both set", func(t *testing.T) {
		cfg := base()
		cfg.AdminEmail = "admin@petcommerce.id"
		cfg.AdminPassword = "supersecret"
		if err := cfg.Validate(); err != nil {
			t.Errorf("want valid, got: %v", err)
		}
	})

	t.Run("neither set", func(t *testing.T) {
		if err := base().Validate(); err != nil {
			t.Errorf("admin bootstrap is optional, got: %v", err)
		}
	})
}

// MIDTRANS_SNAP_URL exists so a developer can point payments at a stub. Honouring it
// in production would let an env var redirect real payments to an arbitrary host, so
// Load must drop it there.
func TestSnapURLOverrideIsIgnoredInProduction(t *testing.T) {
	const stub = "http://localhost:9999/snap"
	t.Setenv("MIDTRANS_SNAP_URL", stub)
	// Load's other production requirements are checked by Validate, not Load, so
	// these are only here to make the intent obvious.
	t.Setenv("JWT_SECRET", strings.Repeat("x", minJWTSecretLen))
	t.Setenv("MIDTRANS_SERVER_KEY", "SB-Mid-server-example")

	t.Run("development honours it", func(t *testing.T) {
		t.Setenv("APP_ENV", "development")
		if got := Load().MidtransSnapURL; got != stub {
			t.Errorf("want %q in development, got %q", stub, got)
		}
	})

	t.Run("production ignores it", func(t *testing.T) {
		t.Setenv("APP_ENV", "production")
		if got := Load().MidtransSnapURL; got != "" {
			t.Errorf("production must ignore the override, got %q", got)
		}
	})
}

// The previous inline strings.Split did not trim, so a perfectly reasonable
// "http://a, http://b" silently failed to match the second origin.
func TestOriginListTrimsWhitespace(t *testing.T) {
	cfg := &Config{AllowedOrigins: "http://localhost:3000, https://petcommerce.id ,,  "}

	got := cfg.OriginList()
	want := []string{"http://localhost:3000", "https://petcommerce.id"}

	if len(got) != len(want) {
		t.Fatalf("got %d origins %v, want %d %v", len(got), got, len(want), want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("origin %d: got %q, want %q", i, got[i], want[i])
		}
	}
}

// nil (not an empty slice) is what tells gin to trust no proxy headers, which is the
// safe default and what keeps ClientIP honest for the rate limiter.
func TestTrustedProxyListDefaultsToNil(t *testing.T) {
	for _, in := range []string{"", "   ", ",", " , "} {
		if got := (&Config{TrustedProxies: in}).TrustedProxyList(); got != nil {
			t.Errorf("TrustedProxies=%q: want nil, got %v", in, got)
		}
	}

	got := (&Config{TrustedProxies: "10.0.0.0/8, 192.168.1.1"}).TrustedProxyList()
	if len(got) != 2 || got[0] != "10.0.0.0/8" || got[1] != "192.168.1.1" {
		t.Errorf("got %v, want [10.0.0.0/8 192.168.1.1]", got)
	}
}

// Validate reports every problem at once so a misconfigured deploy needs one restart
// to fix, not one per mistake.
func TestValidateReportsAllProblemsTogether(t *testing.T) {
	cfg := &Config{
		Env:        "production",
		JWTSecret:  defaultJWTSecret,
		AdminEmail: "admin@petcommerce.id",
		// password intentionally missing
	}

	err := cfg.Validate()
	if err == nil {
		t.Fatal("want errors")
	}
	msg := err.Error()
	for _, want := range []string{"JWT_SECRET", "MIDTRANS_SERVER_KEY", "ADMIN_PASSWORD"} {
		if !strings.Contains(msg, want) {
			t.Errorf("aggregated error should mention %s, got: %v", want, msg)
		}
	}
}
