-- 0005_addresses.sql — saved shipping addresses (FR-3.2, design slide 36).
--
-- Distinct from the address columns on orders: this table is editable, while an
-- order's copy is a frozen record of where a parcel was actually sent.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0005_addresses.sql

CREATE TABLE IF NOT EXISTS addresses (
    id             UUID PRIMARY KEY,
    user_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    label          TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    phone          TEXT NOT NULL,
    address_line   TEXT NOT NULL,
    city           TEXT NOT NULL,
    postal_code    TEXT NOT NULL DEFAULT '',
    is_default     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON addresses (user_id);

-- At most one default per user. A partial unique index states the invariant in the
-- database rather than relying only on the handler getting it right; GORM's
-- AutoMigrate cannot express this, so the two schemas differ here on purpose.
CREATE UNIQUE INDEX IF NOT EXISTS idx_addresses_one_default_per_user
    ON addresses (user_id)
    WHERE is_default;
