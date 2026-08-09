-- 0007_order_timestamps.sql — records when each order transition happened (FR-4.2).
--
-- The status timeline in design slide 39 shows a time against every step. Orders only
-- carried created_at, so a timeline could show which steps were done but not when —
-- and inventing the times would make the page lie.
--
-- Nullable on purpose: NULL means the transition has not happened, which a zero
-- timestamp could not express.
--
-- Existing rows are left NULL rather than backfilled with a guess. An order that was
-- already paid before this migration genuinely has no recorded payment time.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0007_order_timestamps.sql

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS paid_at      TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS shipped_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- The tracking screen lists a user's orders newest first.
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
