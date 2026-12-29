#!/bin/bash
# Takes the App Store screenshots on a Mac made for one job (GitHub's or Expo's; it changes the Mac's time zone):
#   mac.sh <ShaeenAdolt.app> <folder for the pictures>
# Needs the repo's packages installed, Homebrew and Java. Starts a new iPhone simulator, PostgreSQL and the API.
set -euo pipefail
app=$(cd "$1" && pwd)
mkdir -p "$2"
out=$(cd "$2" && pwd)
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../../.."
tmp=$(mktemp -d)
# Without a locale PostgreSQL does not start on a Mac.
export LC_ALL=en_US.UTF-8 HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
failed() {
  set +e
  echo "--- The API said last"; tail -40 "$tmp/api.log"
  echo "--- PostgreSQL said last"; tail -20 "$tmp/postgres.log"
  echo "--- There is"; find "$out" -name "*.png"
}
trap '[ $? = 0 ] || failed 2> /dev/null' EXIT

# Around noon for the app, whenever this runs: morning and evening would show on the pictures.
shift=$((12 - 10#$(date -u +%H)))
if [ "$shift" -ge 0 ]; then zone="Etc/GMT-$shift"; else zone="Etc/GMT+$((-shift))"; fi
sudo -n ln -sf "/var/db/timezone/zoneinfo/$zone" /etc/localtime || echo "The time zone stays as it is"
date

phone=$(xcrun simctl create "App Store" "iPhone 17 Pro Max")
xcrun simctl boot "$phone"

if ! command -v maestro > /dev/null; then
  version=2.13.0
  curl -fsSL -o "$tmp/maestro.zip" "https://github.com/mobile-dev-inc/Maestro/releases/download/cli-$version/maestro.zip"
  echo "ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff  $tmp/maestro.zip" | shasum -a 256 -c
  unzip -q "$tmp/maestro.zip" -d "$tmp"
  export PATH="$tmp/maestro/bin:$PATH"
fi

brew install --quiet postgresql@16
PATH="$(brew --prefix postgresql@16)/bin:$PATH"
pg_ctl -D "$(brew --prefix)/var/postgresql@16" -l "$tmp/postgres.log" -w start
createdb -h localhost screenshots
DATABASE_URL="postgresql://$(whoami)@localhost:5432/screenshots?schema=public"
export DATABASE_URL

pnpm -F @zarify/api prisma:generate
pnpm turbo run build --filter=@zarify/shared
"$here/api.sh" "$tmp/api.log"
node "$here/demo.mjs" "$tmp/demo.json"

xcrun simctl bootstatus "$phone"
node "$here/shoot.mjs" "$app" "$tmp/demo.json" "$out"
