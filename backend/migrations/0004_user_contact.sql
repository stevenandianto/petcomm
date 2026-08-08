-- 0004_user_contact.sql — stores the phone and city the sign-up form already asks
-- for (design slide 23). Both were collected by the web client and discarded,
-- because the users table had nowhere to put them.
--
-- Phone is needed for courier updates and to prefill the checkout recipient; city
-- prefills the shipping destination used for the ongkir calculation.
--
-- Run manually:  psql "$DATABASE_URL" -f migrations/0004_user_contact.sql

-- marketing_opt_in records the newsletter consent the form already collects.
-- Defaults to false so no existing user is treated as having opted in.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone            TEXT    NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS city             TEXT    NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
