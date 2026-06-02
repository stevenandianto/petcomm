-- PetCommerce Launchpad — initial schema (PRD §3)
-- Run with: psql "$DATABASE_URL" -f 0001_init.sql
-- (AutoMigrate in the Go app also creates these; this file is for production
--  migration tooling and review.)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pets (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name      TEXT NOT NULL,
    pet_type  TEXT NOT NULL,
    breed     TEXT,
    age_years INT,
    photo_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_pets_user_id ON pets(user_id);

CREATE TABLE IF NOT EXISTS products (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand        TEXT,
    name         TEXT NOT NULL,
    description  TEXT,
    price        BIGINT NOT NULL,
    stock        INT NOT NULL,
    weight_grams INT NOT NULL,
    category     TEXT,
    pet_category TEXT,
    rating       DOUBLE PRECISION DEFAULT 0,
    review_count INT DEFAULT 0,
    version      INT NOT NULL DEFAULT 0  -- optimistic locking (PRD §4A)
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_pet_category ON products(pet_category);

CREATE TABLE IF NOT EXISTS orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    total_amount    BIGINT NOT NULL,
    shipping_cost   BIGINT DEFAULT 0,
    courier         TEXT,
    tracking_number TEXT,
    status          TEXT NOT NULL DEFAULT 'waiting_for_payment',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_items (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id          UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id        UUID NOT NULL REFERENCES products(id),
    quantity          INT NOT NULL,
    price_at_purchase BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
