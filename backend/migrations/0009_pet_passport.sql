-- 0009_pet_passport.sql — Pet Passport (PRD Menu 3): health profile and records.
--
-- Dates are calendar days as 'YYYY-MM-DD' text: a day has no time zone.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0009_pet_passport.sql

ALTER TABLE pets ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(5,2) NOT NULL DEFAULT 0;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS allergies TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS health_records (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pet_id      UUID NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,              -- vaccine|flea|deworm
    name        TEXT NOT NULL,
    given_on    TEXT NOT NULL,              -- YYYY-MM-DD
    next_due_on TEXT NOT NULL DEFAULT '',   -- YYYY-MM-DD, empty = none planned
    note        TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_health_records_pet_id ON health_records(pet_id);
