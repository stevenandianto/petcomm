-- 0013_pickup_orders.sql — "Ambil Sekalian Grooming": a shop order can be collected
-- at one of the buyer's bookings instead of being shipped. Shipping is then free and
-- the order's address fields hold the shop.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0013_pickup_orders.sql

ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_booking_id UUID;
CREATE INDEX IF NOT EXISTS idx_orders_pickup_booking_id ON orders(pickup_booking_id);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_pickup_orders') THEN
        ALTER TABLE orders
            ADD CONSTRAINT fk_bookings_pickup_orders
            FOREIGN KEY (pickup_booking_id) REFERENCES bookings(id) ON DELETE SET NULL;
    END IF;
END $$;
