package main

import (
	"strings"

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

	// Redis (sessions, hot product cache, distributed locks) — optional in dev.
	if rdb, err := database.ConnectRedis(cfg.RedisURL); err != nil {
		sugar.Warnw("redis unavailable, continuing without cache", "err", err)
	} else {
		sugar.Info("connected to redis")
		_ = rdb
	}

	auth := middleware.NewAuth(cfg.JWTSecret)
	shipping := services.NewShippingService(cfg.RajaOngkirKey)

	authH := &handlers.AuthHandler{DB: db, Auth: auth, Secure: cfg.Env == "production"}
	productH := &handlers.ProductHandler{DB: db}
	petH := &handlers.PetHandler{DB: db}
	orderH := &handlers.OrderHandler{DB: db, Shipping: shipping}
	paymentH := &handlers.PaymentHandler{DB: db, ServerKey: cfg.MidtransServerKey}
	adminH := &handlers.AdminHandler{DB: db}

	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(requestLogger(sugar))
	r.Use(cors.New(cors.Config{
		AllowOrigins:     strings.Split(cfg.AllowedOrigins, ","),
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		ExposeHeaders:    []string{"X-Auth-Token"},
		AllowCredentials: true, // needed for httpOnly cookie auth
	}))

	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"status": "ok"}) })

	v1 := r.Group("/api/v1")
	{
		// Public
		v1.POST("/auth/register", authH.Register)
		v1.POST("/auth/login", authH.Login)
		v1.GET("/products", productH.List)
		v1.GET("/products/:id", productH.Get)
		v1.POST("/payments/webhook", paymentH.Webhook)

		// Authenticated
		secured := v1.Group("")
		secured.Use(auth.Required())
		{
			secured.POST("/pets", petH.Create)
			secured.GET("/pets", petH.List)
			secured.POST("/orders/checkout", orderH.Checkout)
			secured.GET("/orders", orderH.List)
		}

		// Admin (PRD §4) — authenticated AND role-gated. RequireAdmin re-checks the
		// role against the database, so it must follow Required.
		admin := v1.Group("/admin")
		admin.Use(auth.Required(), auth.RequireAdmin(db))
		{
			admin.POST("/products", adminH.CreateProduct)
			admin.PUT("/products/:id", adminH.UpdateProduct)
			admin.DELETE("/products/:id", adminH.DeleteProduct)
			admin.GET("/orders/paid", adminH.ListPaidOrders)
			admin.PUT("/orders/:id/ship", adminH.ShipOrder)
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
