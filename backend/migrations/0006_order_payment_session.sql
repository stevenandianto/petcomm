-- 0006_order_payment_session.sql — stores the gateway's payment session on the order
-- (FR-4.1).
--
-- Requesting payment for an order twice must return the same page. Midtrans rejects a
-- second Snap transaction for an order_id it already holds in a pending state, and
-- working around that by suffixing the id would break the webhook, which resolves
-- notifications by parsing order_id as this order's UUID.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0006_order_payment_session.sql

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_token        TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_redirect_url TEXT NOT NULL DEFAULT '';
