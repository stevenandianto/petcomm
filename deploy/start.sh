#!/bin/sh
# Runs the API on an internal port and the web app on $PORT (the one the host
# exposes). If either process exits, stop the other and exit non-zero, so the
# platform restarts the container instead of serving half an app.
set -u

# Payment return pages default to localhost; point them at this host when the
# platform says where that is (Render sets RENDER_EXTERNAL_URL).
if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export PAYMENT_FINISH_URL="${PAYMENT_FINISH_URL:-$RENDER_EXTERNAL_URL/orders}"
  export BOOKING_FINISH_URL="${BOOKING_FINISH_URL:-$RENDER_EXTERNAL_URL/bookings}"
  export ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-$RENDER_EXTERNAL_URL}"
fi

PORT=$API_PORT /app/petcomm-api &
api=$!

node /app/server.js &
web=$!

trap 'kill "$api" "$web" 2>/dev/null' INT TERM

while kill -0 "$api" 2>/dev/null && kill -0 "$web" 2>/dev/null; do
  sleep 5
done

echo "a process exited; stopping the container" >&2
kill "$api" "$web" 2>/dev/null
wait
exit 1
