-- 0012_partners.sql — many partner shops. Each service belongs to one shop, and a
-- shop's staff log in with the 'partner' role to run that shop's dashboard.
-- Services made before this belong to the original shop, "Toko PetCommerce".
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0012_partners.sql

CREATE TABLE IF NOT EXISTS partners (
    id         UUID PRIMARY KEY,
    name       TEXT NOT NULL,
    city       TEXT NOT NULL DEFAULT '',
    address    TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
    ADD CONSTRAINT users_role_check CHECK (role IN ('customer', 'admin', 'partner'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS partner_id UUID REFERENCES partners(id);
CREATE INDEX IF NOT EXISTS idx_users_partner_id ON users(partner_id);

ALTER TABLE services ADD COLUMN IF NOT EXISTS partner_id UUID REFERENCES partners(id);

INSERT INTO partners (id, name)
SELECT gen_random_uuid(), 'Toko PetCommerce'
WHERE EXISTS (SELECT 1 FROM services WHERE partner_id IS NULL)
  AND NOT EXISTS (SELECT 1 FROM partners WHERE name = 'Toko PetCommerce');

UPDATE services
SET partner_id = (SELECT id FROM partners WHERE name = 'Toko PetCommerce' ORDER BY created_at LIMIT 1)
WHERE partner_id IS NULL;

ALTER TABLE services ALTER COLUMN partner_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_services_partner_id ON services(partner_id);
