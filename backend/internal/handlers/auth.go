package handlers

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/middleware"
	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type AuthHandler struct {
	DB     *gorm.DB
	Auth   *middleware.Auth
	Secure bool // set cookie Secure flag in production
}

// registerReq has no role field on purpose: admin is granted only out-of-band at
// boot, so it cannot be requested here.
type registerReq struct {
	Email    string `json:"email" binding:"required,email"`
	Name     string `json:"name" binding:"required"`
	Password string `json:"password" binding:"required,min=8"`
	Phone    string `json:"phone"`
	City     string `json:"city"`
	// MarketingOptIn must default to false when the field is absent, so a client
	// that omits it never opts the user in by accident.
	MarketingOptIn bool `json:"marketingOptIn"`
}

// normalizeEmail makes "Chewy@Gmail.com" and "chewy@gmail.com" one account. Lookups
// still compare LOWER(email), so accounts saved before this keep working.
func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func (h *AuthHandler) Register(c *gin.Context) {
	var req registerReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}
	req.Email = normalizeEmail(req.Email)

	var existing models.User
	if err := h.DB.Where("LOWER(email) = ?", req.Email).First(&existing).Error; err == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Email ini sudah terdaftar."})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Akun gagal dibuat. Coba lagi, ya."})
		return
	}

	user := models.User{
		Email:          req.Email,
		Name:           req.Name,
		PasswordHash:   string(hash),
		Phone:          req.Phone,
		City:           req.City,
		MarketingOptIn: req.MarketingOptIn,
	}
	if err := h.DB.Create(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Akun gagal dibuat. Coba lagi, ya."})
		return
	}

	h.issueToken(c, user, true)
	c.JSON(http.StatusCreated, gin.H{"user": user})
}

type loginReq struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
	// KeepSignedIn drives cookie lifetime. False issues a session cookie that dies
	// with the browser, which is what the design's unchecked "Keep me signed in"
	// actually promises — previously the checkbox was decorative and every login got
	// the same 7-day cookie.
	KeepSignedIn *bool `json:"keepSignedIn"`
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req loginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgBadInput})
		return
	}

	var user models.User
	if err := h.DB.Where("LOWER(email) = ?", normalizeEmail(req.Email)).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email atau kata sandi salah."})
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email atau kata sandi salah."})
		return
	}

	// Absent means true, so an older client that does not send the field keeps the
	// previous behaviour.
	keep := req.KeepSignedIn == nil || *req.KeepSignedIn
	h.issueToken(c, user, keep)
	c.JSON(http.StatusOK, gin.H{"user": user})
}

// Me returns the authenticated user (FR-1.1). The JWT lives in an httpOnly cookie,
// so the browser cannot read who it is logged in as — this endpoint is how the web
// client learns that. Pets are preloaded because the personalised homepage (FR-1.3)
// needs them on first paint.
func (h *AuthHandler) Me(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var user models.User
	if err := h.DB.Preload("Pets").First(&user, "id = ?", userID).Error; err != nil {
		// A valid token for a deleted user: clear the cookie so the client stops
		// presenting it.
		h.clearCookie(c)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Akun ini sudah tidak ada."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user})
}

// Logout clears the auth cookie. Because the JWT is stateless there is no
// server-side session to destroy — the token stays technically valid until it
// expires. Real revocation needs a denylist; see the token-revocation task.
func (h *AuthHandler) Logout(c *gin.Context) {
	h.clearCookie(c)
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *AuthHandler) clearCookie(c *gin.Context) {
	c.SetSameSite(http.SameSiteLaxMode)
	// maxAge < 0 tells the browser to delete it. The path and Secure flag must match
	// the ones used when setting it, or the browser keeps the original cookie.
	c.SetCookie("pc_token", "", -1, "/", "", h.Secure, true)
}

func (h *AuthHandler) issueToken(c *gin.Context, user models.User, keepSignedIn bool) {
	token, err := h.Auth.GenerateToken(user.ID, user.Role)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal masuk. Coba lagi, ya."})
		return
	}
	// maxAge 0 makes it a session cookie: gone when the browser closes. The JWT
	// itself still carries its own 7-day expiry either way, so this shortens the
	// window but never lengthens it.
	maxAge := 0
	if keepSignedIn {
		maxAge = 7 * 24 * 3600
	}
	// httpOnly cookie prevents XSS token theft (PRD §6.1).
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie("pc_token", token, maxAge, "/", "", h.Secure, true)
	// Also returned in body for mobile clients that use the Authorization header.
	c.Header("X-Auth-Token", token)
}
