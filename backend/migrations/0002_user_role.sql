-- 0002_user_role.sql — adds role-based access control for the Admin panel (PRD §4).
-- Run manually:  psql "$DATABASE_URL" -f migrations/0002_user_role.sql
-- GORM AutoMigrate produces the column but not the CHECK constraint; see
-- internal/database/database.go.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';

-- Constrain the values so a typo cannot silently create a role nothing grants.
ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
    ADD CONSTRAINT users_role_check CHECK (role IN ('customer', 'admin'));

-- Admin lookups happen on every request to /api/v1/admin/*.
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
