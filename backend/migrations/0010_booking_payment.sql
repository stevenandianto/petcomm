-- 0010_booking_payment.sql — online payment for service bookings via Midtrans Snap.
--
-- paid_at is separate from status: status tracks the visit (confirmed → checked_in →
-- …), payment can still happen at the shop. payment_attempt numbers the gateway order
-- id ("BK-<booking id>-<attempt>") because Midtrans never reuses an order id, so a
-- payment that expired or was denied needs a fresh id to try again.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0010_booking_payment.sql

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS paid_at              TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS payment_token        TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_redirect_url TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_attempt      INTEGER NOT NULL DEFAULT 0;
