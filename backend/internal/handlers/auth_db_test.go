package handlers

import (
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/stevenandianto/petcomm/backend/internal/middleware"
)

// An email differing only in case or surrounding spaces is the same account: a phone
// keyboard that capitalises the first letter must not create a second account or
// make sign-in fail.
func TestEmailIgnoresCase(t *testing.T) {
	db := requireDB(t)
	gin.SetMode(gin.TestMode)
	h := &AuthHandler{DB: db, Auth: middleware.NewAuth("test-secret-test-secret-test-secret")}
	r := gin.New()
	r.POST("/register", h.Register)
	r.POST("/login", h.Login)

	w := do(t, r, http.MethodPost, "/register", map[string]any{
		"email": "Chewy@Example.com", "name": "Chewy", "password": "rahasia123",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("register: got %d %s", w.Code, w.Body)
	}

	if w := do(t, r, http.MethodPost, "/login", map[string]any{
		"email": "chewy@example.com", "password": "rahasia123",
	}); w.Code != http.StatusOK {
		t.Fatalf("login with other case: got %d %s", w.Code, w.Body)
	}

	if w := do(t, r, http.MethodPost, "/register", map[string]any{
		"email": "CHEWY@example.com", "name": "Chewy", "password": "rahasia123",
	}); w.Code != http.StatusConflict {
		t.Fatalf("second register with other case: got %d, want 409", w.Code)
	}
}
