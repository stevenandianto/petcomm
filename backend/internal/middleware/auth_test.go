package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

const testSecret = "test-secret-that-is-long-enough-for-hs256"

// protectedRouter exposes what Required() put into the context so tests can assert on
// it rather than on internals.
func protectedRouter(a *Auth) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/me", a.Required(), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"userID":   c.MustGet("userID"),
			"userRole": c.GetString("userRole"),
		})
	})
	return r
}

func get(r *gin.Engine, decorate func(*http.Request)) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, "/me", nil)
	if decorate != nil {
		decorate(req)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestRequiredAcceptsGeneratedToken(t *testing.T) {
	a := NewAuth(testSecret)
	userID := uuid.New()

	token, err := a.GenerateToken(userID, models.RoleCustomer)
	if err != nil {
		t.Fatalf("GenerateToken: %v", err)
	}

	t.Run("via cookie", func(t *testing.T) {
		w := get(protectedRouter(a), func(req *http.Request) {
			req.AddCookie(&http.Cookie{Name: "pc_token", Value: token})
		})
		if w.Code != http.StatusOK {
			t.Fatalf("want 200, got %d: %s", w.Code, w.Body)
		}
		if body := w.Body.String(); !strings.Contains(body, userID.String()) {
			t.Errorf("response should carry the user id, got %s", body)
		}
	})

	t.Run("via bearer header", func(t *testing.T) {
		w := get(protectedRouter(a), func(req *http.Request) {
			req.Header.Set("Authorization", "Bearer "+token)
		})
		if w.Code != http.StatusOK {
			t.Errorf("want 200, got %d: %s", w.Code, w.Body)
		}
	})
}

func TestGenerateTokenCarriesRoleClaim(t *testing.T) {
	a := NewAuth(testSecret)

	for _, role := range []models.UserRole{models.RoleCustomer, models.RoleAdmin} {
		token, err := a.GenerateToken(uuid.New(), role)
		if err != nil {
			t.Fatalf("GenerateToken(%s): %v", role, err)
		}

		w := get(protectedRouter(a), func(req *http.Request) {
			req.Header.Set("Authorization", "Bearer "+token)
		})
		if w.Code != http.StatusOK {
			t.Fatalf("want 200, got %d: %s", w.Code, w.Body)
		}
		if !strings.Contains(w.Body.String(), string(role)) {
			t.Errorf("want role %s in context, got %s", role, w.Body)
		}
	}
}

func TestRequiredRejectsBadTokens(t *testing.T) {
	a := NewAuth(testSecret)
	userID := uuid.New()

	signedWithOtherKey, err := NewAuth("a-completely-different-signing-secret").
		GenerateToken(userID, models.RoleCustomer)
	if err != nil {
		t.Fatalf("setup: %v", err)
	}

	expired := mustSign(t, jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": userID.String(),
		"exp": time.Now().Add(-time.Hour).Unix(),
	}, testSecret)

	notAUUID := mustSign(t, jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": "not-a-uuid",
		"exp": time.Now().Add(time.Hour).Unix(),
	}, testSecret)

	// alg=none: the classic algorithm-confusion attack. Required pins the signing
	// method to HMAC, so this must be refused.
	unsigned, err := jwt.NewWithClaims(jwt.SigningMethodNone, jwt.MapClaims{
		"sub": userID.String(),
		"exp": time.Now().Add(time.Hour).Unix(),
	}).SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatalf("setup unsigned token: %v", err)
	}

	cases := map[string]string{
		"empty":                 "",
		"garbage":               "not.a.token",
		"signed with other key": signedWithOtherKey,
		"expired":               expired,
		"subject is not a uuid": notAUUID,
		"unsigned (alg=none)":   unsigned,
	}

	for name, token := range cases {
		t.Run(name, func(t *testing.T) {
			w := get(protectedRouter(a), func(req *http.Request) {
				if token != "" {
					req.Header.Set("Authorization", "Bearer "+token)
				}
			})
			if w.Code != http.StatusUnauthorized {
				t.Errorf("want 401 for %s, got %d: %s", name, w.Code, w.Body)
			}
		})
	}
}

// The cookie is the PRD's primary transport (§6.1); the header is the mobile
// fallback. When both are present the cookie wins.
func TestCookieTakesPrecedenceOverHeader(t *testing.T) {
	a := NewAuth(testSecret)
	cookieUser := uuid.New()

	cookieToken, err := a.GenerateToken(cookieUser, models.RoleCustomer)
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	headerToken, err := a.GenerateToken(uuid.New(), models.RoleAdmin)
	if err != nil {
		t.Fatalf("setup: %v", err)
	}

	w := get(protectedRouter(a), func(req *http.Request) {
		req.AddCookie(&http.Cookie{Name: "pc_token", Value: cookieToken})
		req.Header.Set("Authorization", "Bearer "+headerToken)
	})

	if w.Code != http.StatusOK {
		t.Fatalf("want 200, got %d: %s", w.Code, w.Body)
	}
	if !strings.Contains(w.Body.String(), cookieUser.String()) {
		t.Errorf("cookie identity should win, got %s", w.Body)
	}
}

// RequireAdmin must refuse rather than fall through when it runs without Required
// having populated the context — a misordered middleware chain is a bug, not an
// authorisation grant.
func TestRequireAdminRefusesWithoutAuthenticatedUser(t *testing.T) {
	gin.SetMode(gin.TestMode)
	a := NewAuth(testSecret)

	r := gin.New()
	// Deliberately omitting a.Required(). DB is nil: the handler must abort before
	// ever reaching a query.
	r.GET("/admin", a.RequireAdmin(nil), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"reached": true})
	})

	req := httptest.NewRequest(http.MethodGet, "/admin", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("want 401, got %d: %s", w.Code, w.Body)
	}
}

func mustSign(t *testing.T, method jwt.SigningMethod, claims jwt.MapClaims, secret string) string {
	t.Helper()
	s, err := jwt.NewWithClaims(method, claims).SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("sign: %v", err)
	}
	return s
}
