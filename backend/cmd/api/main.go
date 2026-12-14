package main

import (
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"github.com/stevenandianto/petcomm/backend/internal/config"
	"github.com/stevenandianto/petcomm/backend/internal/database"
	"github.com/stevenandianto/petcomm/backend/internal/handlers"
	"github.com/stevenandianto/petcomm/backend/internal/middleware"
	"github.com/stevenandianto/petcomm/backend/internal/services"
)

func main() {
	cfg := config.Load()

	// Structured logging (PRD §6.2) — zap.
	var logger *zap.Logger
	if cfg.Env == "production" {
		logger, _ = zap.NewProduction()
	} else {
		logger, _ = zap.NewDevelopment()
	}
	defer func() { _ = logger.Sync() }()
	sugar := logger.Sugar()

	// Fail fast on unsafe configuration before anything binds a port.
	if err := cfg.Validate(); err != nil {
		sugar.Fatalw("invalid configuration", "err", err)
	}

	// PostgreSQL
	db, err := database.Connect(cfg.DatabaseURL)
	if err != nil {
		sugar.Fatalw("failed to connect to database", "err", err)
	}
	if err := database.AutoMigrate(db); err != nil {
		sugar.Fatalw("migration failed", "err", err)
	}
	if err := database.Seed(db); err != nil {
		sugar.Warnw("seed failed", "err", err)
	}
	// Admin bootstrap (PRD §4). Fatal on failure: booting with no way to reach the
	// admin panel is a misconfiguration, not something to warn past.
	if created, err := database.EnsureAdmin(db, cfg.AdminEmail, cfg.AdminPassword); err != nil {
		sugar.Fatalw("admin bootstrap failed", "err", err)
	} else if created {
		sugar.Infow("created bootstrap admin", "email", cfg.AdminEmail)
	} else if cfg.AdminEmail != "" {
		sugar.Infow("bootstrap admin present", "email", cfg.AdminEmail)
	}

	// Redis backs the auth rate limiter. Optional in dev: the limiter fails open and
	// says so rather than blocking logins when the cache is missing.
	rdb, err := database.ConnectRedis(cfg.RedisURL)
	if err != nil {
		sugar.Warnw("redis unavailable, auth rate limiting is disabled", "err", err)
		rdb = nil
	} else {
		sugar.Info("connected to redis")
	}

	auth := middleware.NewAuth(cfg.JWTSecret)
	limiter := middleware.NewRateLimiter(rdb)
	limiter.Warn = func(msg string) { sugar.Warn(msg) }
	shipping := services.NewShippingService(cfg.RajaOngkirKey)

	// Pet photo storage (FR-1.2). Non-fatal: the rest of the API works without it,
	// and photo uploads return 503 rather than the whole service refusing to boot.
	photos, err := services.NewPhotoStore(cfg.UploadDir, cfg.MaxUploadBytes)
	if err != nil {
		sugar.Warnw("photo uploads disabled", "dir", cfg.UploadDir, "err", err)
		photos = nil
	}

	authH := &handlers.AuthHandler{DB: db, Auth: auth, Secure: cfg.Env == "production"}
	productH := &handlers.ProductHandler{DB: db}
	petH := &handlers.PetHandler{DB: db, Uploads: photos}
	payments := services.NewPaymentService(
		cfg.MidtransServerKey,
		cfg.MidtransProduction,
		cfg.PaymentFinishURL,
		cfg.PaymentExpiryHours,
	)
	if cfg.MidtransSnapURL != "" {
		payments.BaseURL = cfg.MidtransSnapURL
		sugar.Warnw("payments pointed at an overridden endpoint (non-production only)",
			"url", cfg.MidtransSnapURL)
	}
	if !payments.Configured() {
		sugar.Warn("MIDTRANS_SERVER_KEY is unset: payment sessions and webhook verification are both unavailable")
	} else if cfg.MidtransProduction {
		sugar.Warn("payments are pointed at the LIVE Midtrans endpoint")
	} else {
		sugar.Info("payments using the Midtrans sandbox endpoint")
	}

	orderH := &handlers.OrderHandler{DB: db, Shipping: shipping, Payments: payments}
	paymentH := &handlers.PaymentHandler{DB: db, ServerKey: cfg.MidtransServerKey}
	adminH := &handlers.AdminHandler{DB: db}
	partnerH := &handlers.PartnerHandler{DB: db}
	addressH := &handlers.AddressHandler{DB: db}
	shippingH := &handlers.ShippingHandler{Shipping: shipping}
	bookingH := &handlers.BookingHandler{DB: db, Payments: payments, FinishURL: cfg.BookingFinishURL}

	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	// Only believe X-Forwarded-For from proxies we name. Trusting every proxy (gin's
	// default) would let any client set its own ClientIP and get a fresh rate-limit
	// quota per request.
	if err := r.SetTrustedProxies(cfg.TrustedProxyList()); err != nil {
		sugar.Fatalw("invalid TRUSTED_PROXIES", "err", err)
	}
	r.Use(gin.Recovery())
	r.Use(requestLogger(sugar))
	r.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.OriginList(),
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		ExposeHeaders:    []string{"X-Auth-Token"},
		AllowCredentials: true, // needed for httpOnly cookie auth
	}))

	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"status": "ok"}) })

	// Serve uploaded pet photos. nosniff matters here: these bytes came from users,
	// and without it a browser may second-guess the Content-Type and execute
	// something. Only raster images get past PhotoStore's validation, so this is a
	// second line rather than the only one.
	if photos != nil {
		r.Use(func(c *gin.Context) {
			if strings.HasPrefix(c.Request.URL.Path, services.URLPrefix) {
				c.Header("X-Content-Type-Options", "nosniff")
				c.Header("Content-Security-Policy", "default-src 'none'; img-src 'self'")
			}
			c.Next()
		})
		r.Static(services.URLPrefix, cfg.UploadDir)
	}

	v1 := r.Group("/api/v1")
	{
		// Public. The auth endpoints are rate limited per IP: login to bound
		// credential stuffing, register to bound account spam.
		v1.POST("/auth/register",
			limiter.ByIP("auth:register", 5, time.Hour),
			authH.Register)
		v1.POST("/auth/login",
			limiter.ByIP("auth:login", 10, 15*time.Minute),
			authH.Login)
		v1.GET("/products", productH.List)
		v1.GET("/products/:id", productH.Get)
		v1.POST("/payments/webhook", paymentH.Webhook)
		// Services and their free slots are public, like the product catalog.
		v1.GET("/services", bookingH.ListServices)
		v1.GET("/services/:id/slots", bookingH.Slots)

		// Authenticated
		secured := v1.Group("")
		secured.Use(auth.Required())
		{
			// Session introspection: the httpOnly cookie is unreadable from JS, so the
			// client asks the server who it is.
			secured.GET("/auth/me", authH.Me)
			secured.POST("/auth/logout", authH.Logout)
			secured.POST("/pets", petH.Create)
			secured.GET("/pets", petH.List)
			secured.PUT("/pets/:id", petH.Update)
			secured.DELETE("/pets/:id", petH.Delete)
			secured.POST("/pets/:id/photo", petH.UploadPhoto)

			// Pet Passport (PRD Menu 3).
			secured.GET("/pets/:id/passport", petH.Passport)
			secured.GET("/passport/upcoming", petH.Upcoming)
			secured.PUT("/pets/:id/health", petH.UpdateHealth)
			secured.POST("/pets/:id/records", petH.AddRecord)
			secured.DELETE("/pets/:id/records/:recordId", petH.DeleteRecord)
			// Saved shipping addresses (FR-3.2, slide 36).
			secured.GET("/addresses", addressH.List)
			secured.POST("/addresses", addressH.Create)
			secured.PUT("/addresses/:id", addressH.Update)
			secured.DELETE("/addresses/:id", addressH.Delete)

			// Shipping quotes, so checkout can show prices before an order exists.
			secured.GET("/shipping/quotes", shippingH.Quotes)
			secured.GET("/shipping/cities", shippingH.Cities)

			secured.POST("/orders/checkout", orderH.Checkout)
			secured.GET("/orders", orderH.List)
			secured.GET("/orders/:id", orderH.Get)
			// Creates or returns the gateway payment session (FR-4.1). Separate from
			// checkout so a gateway failure cannot disturb the stock transaction.
			secured.POST("/orders/:id/payment", orderH.Pay)
			// Buyer confirms delivery, reaching the PRD's final status (FR-4.2).
			secured.POST("/orders/:id/received", orderH.Received)

			// Service bookings (PRD Flow 3). Paid online via Midtrans or at the shop.
			secured.POST("/bookings", bookingH.Create)
			secured.GET("/bookings", bookingH.List)
			secured.POST("/bookings/:id/cancel", bookingH.Cancel)
			secured.POST("/bookings/:id/payment", bookingH.Pay)
		}

		// Admin (PRD §4) — authenticated AND role-gated. RequireAdmin re-checks the
		// role against the database, so it must follow Required.
		admin := v1.Group("/admin")
		admin.Use(auth.Required(), auth.RequireAdmin(db))
		{
			admin.POST("/products", adminH.CreateProduct)
			admin.PUT("/products/:id", adminH.UpdateProduct)
			admin.DELETE("/products/:id", adminH.DeleteProduct)
			admin.GET("/orders", adminH.ListOrders)
			admin.GET("/orders/paid", adminH.ListPaidOrders)
			admin.PUT("/orders/:id/ship", adminH.ShipOrder)
			admin.GET("/partners", partnerH.ListPartners)
			admin.POST("/partners", partnerH.CreatePartner)
			admin.PUT("/partners/:id", partnerH.UpdatePartner)
			admin.POST("/partners/:id/staff", partnerH.AddStaff)
			admin.DELETE("/partners/:id/staff/:userId", partnerH.RemoveStaff)
		}

		// Partner dashboard: the admin sees every shop, a partner shop's staff only
		// their own (RequireStaff sets which; the handlers scope by it).
		staff := v1.Group("/admin")
		staff.Use(auth.Required(), auth.RequireStaff(db))
		{
			staff.GET("/bookings", bookingH.AdminList)
			staff.POST("/bookings/:id/advance", bookingH.Advance)
			staff.POST("/bookings/:id/cancel", bookingH.AdminCancel)
			staff.GET("/summary", partnerH.Summary)
			staff.GET("/services", partnerH.ListServices)
			staff.POST("/services", partnerH.CreateService)
			staff.PUT("/services/:id", partnerH.UpdateService)
			staff.GET("/customers", partnerH.Customers)
		}
	}

	sugar.Infow("starting server", "port", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		sugar.Fatalw("server stopped", "err", err)
	}
}

func requestLogger(sugar *zap.SugaredLogger) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		sugar.Infow("request",
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", c.Writer.Status(),
		)
	}
}
