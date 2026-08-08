-- 0003_order_address.sql — persists the shipping destination on the order (FR-3.2)
-- and adds the 'cancelled' status used when a payment is denied/expired/cancelled.
--
-- Before this migration, checkout accepted a destination city and discarded it, so
-- no order could actually be fulfilled.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0003_order_address.sql

-- DEFAULT '' backfills any pre-existing rows; new orders always supply these
-- because the checkout handler requires them.
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS recipient_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS phone          TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS address_line   TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS city           TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS postal_code    TEXT NOT NULL DEFAULT '';

-- Status is an enum in the model but was unconstrained in the database, which is how
-- 'completed' ended up declared-but-unreachable without anything noticing.
ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders
    ADD CONSTRAINT orders_status_check CHECK (
        status IN ('waiting_for_payment', 'paid', 'shipped', 'completed', 'cancelled')
    );
