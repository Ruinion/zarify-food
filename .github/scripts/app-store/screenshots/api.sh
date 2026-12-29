#!/bin/bash
# Starts the API with the demo catalog for the App Store screenshots, on port 3100, and leaves it running:
#   DATABASE_URL=<an empty database> api.sh <log file>
# Maps and roads are the real ones (OpenStreetMap), so that the order screen looks as it does for people.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
log=$(realpath "$1" 2> /dev/null || echo "$1")
cd "$here/../../../../apps/api"
pnpm exec prisma migrate deploy
node -r @swc-node/register prisma/seed.ts
psql "${DATABASE_URL%%\?*}" -v ON_ERROR_STOP=1 -qf "$here/demo.sql"
# Not nohup: on Expo's Macs it "can't detach from console".
(
  trap '' HUP
  export PORT=3100 JWT_SECRET=screenshots OTP_DEV_CODE=1234 RATE_LIMITS=off PUSH=off UNANSWERED_ORDERS=off
  exec node -r @swc-node/register src/main.ts > "$log" 2>&1 < /dev/null
) &
for _ in $(seq 60); do
  curl -fs http://localhost:3100/v1/cities > /dev/null && exit 0
  sleep 1
done
cat "$log"
exit 1
