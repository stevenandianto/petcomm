#!/bin/sh
# Runs the API on an internal port and the web app on $PORT (10000 when unset),
# the port the host routes to and health-checks.
# If either process exits, stop the other and exit non-zero, so the platform
# restarts the container instead of serving half an app.
set -u

# Payment return pages default to localhost; point them at this host when the
# platform says where that is (Render sets RENDER_EXTERNAL_URL).
if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export PAYMENT_FINISH_URL="${PAYMENT_FINISH_URL:-$RENDER_EXTERNAL_URL/orders}"
  export BOOKING_FINISH_URL="${BOOKING_FINISH_URL:-$RENDER_EXTERNAL_URL/bookings}"
  export ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-$RENDER_EXTERNAL_URL}"
fi

# Without DATABASE_URL the API falls back to a local Postgres that this
# container doesn't have, and the only clue is a dial error on localhost.
if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is empty: set it on this service to the database's connection URL" >&2
fi

# A host with no secret generator (Railway) gets a random one per boot. Logins
# then reset on a restart, which is fine for a test server.
if [ -z "${JWT_SECRET:-}" ]; then
  JWT_SECRET=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  export JWT_SECRET
  echo "JWT_SECRET not set; generated one for this boot" >&2
fi

PORT=$API_PORT /app/petcomm-api &
api=$!

PORT=${PORT:-10000} node /app/server.js &
web=$!

trap 'kill "$api" "$web" 2>/dev/null' INT TERM

while kill -0 "$api" 2>/dev/null && kill -0 "$web" 2>/dev/null; do
  sleep 5
done

echo "a process exited; stopping the container" >&2
kill "$api" "$web" 2>/dev/null
wait
exit 1
