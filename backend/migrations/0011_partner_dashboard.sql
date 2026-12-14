-- 0011_partner_dashboard.sql — the shop switches services off in the partner
-- dashboard. Switched off, not deleted: past bookings still point at them.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0011_partner_dashboard.sql

ALTER TABLE services ADD COLUMN IF NOT EXISTS inactive BOOLEAN NOT NULL DEFAULT false;
