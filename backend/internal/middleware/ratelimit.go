package middleware

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

// RateLimiter is a fixed-window counter backed by Redis. It exists primarily to put
// a ceiling on credential stuffing against /auth/login, which was previously
// unbounded.
//
// Fixed windows allow up to 2x the limit across a window boundary. That is an
// accepted trade for the simplicity; the goal is to make automated guessing
// expensive, not to meter traffic precisely.
type RateLimiter struct {
	rdb *redis.Client
	// Warn is called once if the limiter is asked to run without Redis, so a
	// deployment cannot quietly lose its rate limiting.
	Warn func(msg string)
}

func NewRateLimiter(rdb *redis.Client) *RateLimiter {
	return &RateLimiter{rdb: rdb}
}

// Enabled reports whether the limiter can actually enforce anything.
func (rl *RateLimiter) Enabled() bool { return rl != nil && rl.rdb != nil }

// ByIP limits requests per client IP.
//
// The IP comes from gin's ClientIP(), which honours X-Forwarded-For. That is only
// trustworthy if trusted proxies are configured — see SetTrustedProxies in main.
// With every proxy trusted, a client can spoof the header and get a fresh quota per
// request, which would make this middleware decorative.
func (rl *RateLimiter) ByIP(bucket string, limit int, window time.Duration) gin.HandlerFunc {
	warned := false

	return func(c *gin.Context) {
		if !rl.Enabled() {
			if !warned {
				warned = true
				if rl != nil && rl.Warn != nil {
					rl.Warn(fmt.Sprintf(
						"rate limiting disabled for %q: no Redis connection; %s is unprotected against brute force",
						bucket, c.FullPath(),
					))
				}
			}
			c.Next()
			return
		}

		key := fmt.Sprintf("ratelimit:%s:%s", bucket, c.ClientIP())
		ctx, cancel := context.WithTimeout(c.Request.Context(), 500*time.Millisecond)
		defer cancel()

		count, err := rl.rdb.Incr(ctx, key).Result()
		if err != nil {
			// Redis is down. Fail open: locking every user out of login because the
			// cache is unavailable is a worse outage than the window of unlimited
			// attempts this allows.
			if rl.Warn != nil {
				rl.Warn(fmt.Sprintf("rate limiter unavailable for %q: %v", bucket, err))
			}
			c.Next()
			return
		}

		// Only the request that created the counter sets the TTL, so the window is
		// anchored to the first attempt rather than sliding forward on every hit.
		// Without NX, a steady stream of requests would push the expiry out forever
		// and the counter would never reset.
		if count == 1 {
			rl.rdb.Expire(ctx, key, window)
		}

		if count > int64(limit) {
			retryAfter := window
			if ttl, err := rl.rdb.TTL(ctx, key).Result(); err == nil && ttl > 0 {
				retryAfter = ttl
			}
			c.Header("Retry-After", strconv.Itoa(int(retryAfter.Seconds()+0.999)))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":      "Terlalu banyak percobaan. Coba lagi nanti, ya.",
				"retryAfter": int(retryAfter.Seconds() + 0.999),
			})
			return
		}

		c.Next()
	}
}
