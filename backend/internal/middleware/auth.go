package middleware

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/stevenandianto/petcomm/backend/internal/models"
)

type Auth struct {
	Secret string
}

func NewAuth(secret string) *Auth { return &Auth{Secret: secret} }

// GenerateToken issues a signed JWT for a user. The role claim is a convenience
// for clients deciding what UI to show; it is never the basis for authorisation —
// see RequireAdmin.
func (a *Auth) GenerateToken(userID uuid.UUID, role models.UserRole) (string, error) {
	claims := jwt.MapClaims{
		"sub":  userID.String(),
		"role": string(role),
		"exp":  time.Now().Add(7 * 24 * time.Hour).Unix(),
		"iat":  time.Now().Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(a.Secret))
}

// Required is gin middleware that rejects requests without a valid JWT.
// Token is read from the httpOnly cookie first (PRD security spec), then the
// Authorization header as a fallback for mobile/API clients.
func (a *Auth) Required() gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenStr := a.extractToken(c)
		if tokenStr == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Kamu perlu masuk dulu."})
			return
		}
		token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, jwt.ErrSignatureInvalid
			}
			return []byte(a.Secret), nil
		})
		if err != nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Sesimu sudah berakhir. Silakan masuk lagi."})
			return
		}
		claims, _ := token.Claims.(jwt.MapClaims)
		sub, _ := claims["sub"].(string)
		userID, err := uuid.Parse(sub)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Sesimu sudah berakhir. Silakan masuk lagi."})
			return
		}
		c.Set("userID", userID)
		if role, ok := claims["role"].(string); ok {
			c.Set("userRole", role)
		}
		c.Next()
	}
}

// RequireAdmin gates the Admin panel endpoints (PRD §4). It must be chained after
// Required.
//
// The role is re-read from the database rather than taken from the JWT claim on
// purpose: tokens live for 7 days and there is no revocation list, so trusting the
// claim would leave a demoted admin with full access for up to a week. One indexed
// primary-key lookup per admin request is a cheap price for immediate revocation.
func (a *Auth) RequireAdmin(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, ok := c.Get("userID")
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Kamu perlu masuk dulu."})
			return
		}
		var user models.User
		if err := db.Select("id", "role").First(&user, "id = ?", userID).Error; err != nil {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Kamu tidak punya akses ke halaman ini."})
			return
		}
		if user.Role != models.RoleAdmin {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Butuh akun dengan peran admin."})
			return
		}
		c.Next()
	}
}

// RequireStaff gates the partner dashboard: the platform admin, who sees every shop,
// or a partner shop's staff, who see only theirs. For staff it sets "partnerID" for
// the handlers to scope by. Re-read from the database like RequireAdmin, so moving
// or removing a staff login takes effect at once.
func (a *Auth) RequireStaff(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, ok := c.Get("userID")
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Kamu perlu masuk dulu."})
			return
		}
		var user models.User
		if err := db.Select("id", "role", "partner_id").First(&user, "id = ?", userID).Error; err != nil {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Kamu tidak punya akses ke halaman ini."})
			return
		}
		switch {
		case user.Role == models.RoleAdmin:
		case user.Role == models.RolePartner && user.PartnerID != nil:
			c.Set("partnerID", *user.PartnerID)
		default:
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Butuh akun admin atau staf toko mitra."})
			return
		}
		c.Next()
	}
}

func (a *Auth) extractToken(c *gin.Context) string {
	if cookie, err := c.Cookie("pc_token"); err == nil && cookie != "" {
		return cookie
	}
	header := c.GetHeader("Authorization")
	if strings.HasPrefix(header, "Bearer ") {
		return strings.TrimPrefix(header, "Bearer ")
	}
	return ""
}
