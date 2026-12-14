-- 0008_bookings.sql — bookable services and bookings (PRD Menu 2, Flow 3).
--
-- One shop for now: services have no partner_id yet. Slots are hourly and are not
-- stored; a slot is full when its count of non-cancelled bookings reaches the
-- service's capacity, checked under a row lock on the service.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0008_bookings.sql

CREATE TABLE IF NOT EXISTS services (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind             TEXT NOT NULL,          -- grooming|daycare|vet
    name             TEXT NOT NULL,
    description      TEXT,
    price            BIGINT NOT NULL,
    duration_minutes INT NOT NULL,
    capacity         INT NOT NULL,
    pet_category     TEXT                    -- empty = any pet type
);
CREATE INDEX IF NOT EXISTS idx_services_kind ON services(kind);

CREATE TABLE IF NOT EXISTS bookings (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pet_id       UUID NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    service_id   UUID NOT NULL REFERENCES services(id),
    starts_at    TIMESTAMPTZ NOT NULL,
    price        BIGINT NOT NULL,
    note         TEXT,
    status       TEXT NOT NULL DEFAULT 'confirmed',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    cancelled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_service_slot ON bookings(service_id, starts_at);
