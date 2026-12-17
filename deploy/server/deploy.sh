#!/bin/bash
# Runs on the production server as root, called by .github/workflows/deploy.yml after it has unpacked a
# release into /srv/zarify/releases/<sha> and written /srv/zarify/env/app.env (and backup.env).
# Needs RELEASE, API_HOST and WEB_HOST; API_ALIASES and WEB_ALIASES (optional, comma-separated) are served too.
# ADMIN_PHONE (optional) is made an admin; TEST_USERS=on adds test-users.sql.
# RESTORE_FROM_BACKUP=on (moving to a new server): an empty database gets the newest dump from the ops bucket,
# and the uploads are copied back; a database that already has tables is left alone.
set -euo pipefail
: "${RELEASE:?}" "${API_HOST:?}" "${WEB_HOST:?}"
export RELEASE API_HOST WEB_HOST
# Every name Caddy answers for (and gets a certificate for); the first is the one links and the app use.
export API_SITES="$API_HOST${API_ALIASES:+, $API_ALIASES}" WEB_SITES="$WEB_HOST${WEB_ALIASES:+, $WEB_ALIASES}"

ROOT=/srv/zarify
ENV_DIR=$ROOT/env
REL_DIR=$(cd "$(dirname "$0")/../.." && pwd)
log() { echo "== $*"; }

mountpoint -q "$ROOT" || { echo "$ROOT is not mounted: the data volume is missing" >&2; exit 1; }
mkdir -p "$ENV_DIR" "$ROOT/backups" "$ROOT/data/postgres" "$ROOT/data/redis" "$ROOT/data/uploads" \
  "$ROOT/data/caddy/data" "$ROOT/data/caddy/config"
chmod 700 "$ENV_DIR"
chown 1000:1000 "$ROOT/data/uploads"   # the API runs as "node" (uid 1000)

# Secrets are made here once and never leave the server.
rand() { openssl rand -hex 32; }
umask 077
if [ ! -f "$ENV_DIR/postgres.env" ]; then
  log "generating database password"
  printf 'POSTGRES_USER=zarify\nPOSTGRES_DB=zarify\nPOSTGRES_PASSWORD=%s\n' "$(rand)" > "$ENV_DIR/postgres.env"
fi
if [ ! -f "$ENV_DIR/secrets.env" ]; then
  log "generating API secrets"
  pw=$(sed -n 's/^POSTGRES_PASSWORD=//p' "$ENV_DIR/postgres.env")
  {
    echo "DATABASE_URL=postgresql://zarify:$pw@postgres:5432/zarify?schema=public"
    echo "JWT_SECRET=$(rand)"
    echo "FILES_SIGNING_SECRET=$(rand)"
    echo "PRELUDE_WEBHOOK_TOKEN=$(rand)"
  } > "$ENV_DIR/secrets.env"
fi
[ -f "$ENV_DIR/app.env" ] || { echo "$ENV_DIR/app.env is missing" >&2; exit 1; }
if grep -q '^PRELUDE_API_KEY=.' "$ENV_DIR/app.env" && ! grep -q '^PRELUDE_CALLBACK_URL=' "$ENV_DIR/app.env"; then
  token=$(sed -n 's/^PRELUDE_WEBHOOK_TOKEN=//p' "$ENV_DIR/secrets.env")
  echo "PRELUDE_CALLBACK_URL=https://$API_HOST/v1/webhooks/prelude?token=$token" >> "$ENV_DIR/app.env"
fi
umask 022

dc() { docker compose -f "$REL_DIR/deploy/compose.yml" "$@"; }

log "building $RELEASE"
dc build api web

log "starting database and redis"
dc up -d --wait postgres redis

if [ "${RESTORE_FROM_BACKUP:-}" = on ]; then
  has_tables=$(docker exec zarify-postgres psql -tA -U zarify -d zarify -c "SELECT to_regclass('public._prisma_migrations') IS NOT NULL")
  if [ "$has_tables" = t ]; then
    log "database is not empty: not restoring a backup"
  else
    [ -f "$ENV_DIR/backup.env" ] || { echo "$ENV_DIR/backup.env is missing: cannot reach the backups" >&2; exit 1; }
    bucket=$(sed -n 's/^BACKUP_BUCKET=//p' "$ENV_DIR/backup.env")
    rcl() {
      docker run --rm --env-file "$ENV_DIR/backup.env" -v "$ROOT/backups:/backups" -v "$ROOT/data/uploads:/uploads" \
        rclone/rclone:1 "$@"
    }
    dump=$(rcl lsf --files-only "ops:$bucket/backups/db" | grep '^db-.*\.dump$' | sort | tail -n 1)
    [ -n "$dump" ] || { echo "no database backup in $bucket/backups/db" >&2; exit 1; }
    log "restoring $dump"
    rcl copyto "ops:$bucket/backups/db/$dump" "/backups/$dump"
    docker exec -i zarify-postgres pg_restore -U zarify -d zarify --no-owner --exit-on-error < "$ROOT/backups/$dump"
    log "copying uploads back"
    rcl copy "ops:$bucket/backups/uploads" /uploads
    chown -R 1000:1000 "$ROOT/data/uploads"
  fi
fi

log "applying migrations"
dc run --rm api node_modules/.bin/prisma migrate deploy

log "adding missing starting cities"
docker exec -i zarify-postgres psql -q -U zarify -d zarify -v ON_ERROR_STOP=1 < "$REL_DIR/deploy/server/cities.sql"

if [ "${TEST_USERS:-off}" = on ]; then
  log "adding test accounts (TEST_USERS=on)"
  docker exec -i zarify-postgres psql -q -U zarify -d zarify -v ON_ERROR_STOP=1 < "$REL_DIR/deploy/server/test-users.sql"
fi

if [ "${DEMO_DATA:-off}" = on ]; then
  log "adding demo venues and couriers (DEMO_DATA=on)"
  dc run --rm api node -r @swc-node/register prisma/demo-data.ts
fi

if [ "${REAL_VENUES:-off}" = on ]; then
  log "adding real venues from OpenStreetMap, hiding demo venues (REAL_VENUES=on)"
  # WEB_URL: venue and dish photos are served from the web panel (apps/web/public/stock), not Unsplash.
  dc run --rm -e WEB_URL="https://$WEB_HOST" api node -r @swc-node/register prisma/real-venues.ts
fi

if [ -n "${ADMIN_PHONE:-}" ]; then
  if [[ ! "$ADMIN_PHONE" =~ ^\+[1-9][0-9]{7,14}$ ]]; then
    echo "ADMIN_PHONE must be a full number with +, e.g. +998901234567" >&2
    exit 1
  fi
  log "making $ADMIN_PHONE an admin"
  docker exec -i zarify-postgres psql -q -U zarify -d zarify -v ON_ERROR_STOP=1 -v phone="$ADMIN_PHONE" <<'SQL'
INSERT INTO "User" (id, phone, role) VALUES ('adm' || md5(random()::text), :'phone', 'admin')
ON CONFLICT (phone) DO UPDATE SET role = 'admin';
SQL
fi

log "starting $RELEASE"
dc up -d --remove-orphans

log "waiting for the API"
ok=""
for _ in $(seq 1 60); do
  if dc exec -T api node -e "fetch('http://localhost:3000/v1/cities').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"; then
    ok=1
    break
  fi
  sleep 2
done
[ -n "$ok" ] || { dc logs --tail 100 api >&2; echo "the API did not come up" >&2; exit 1; }

ln -sfn "$REL_DIR" "$ROOT/current"

# Caddy waits longer and longer between tries for a certificate whose DNS was not ready. Once DNS points
# here, a deploy restarts it so the missing certificates come at once.
certs=$ROOT/data/caddy/data/caddy/certificates
for h in "$API_HOST" "$WEB_HOST"; do
  if ! ls -d "$certs"/*/"$h" >/dev/null 2>&1 && getent ahostsv4 "$h" | awk '{ print $1 }' | grep -qxF "${SERVER_IP:-none}"; then
    log "DNS for $h points here but it has no certificate yet: restarting Caddy"
    dc restart caddy
    break
  fi
done

if [ -f "$ENV_DIR/backup.env" ]; then
  install -m 0755 "$REL_DIR/deploy/server/backup.sh" /usr/local/sbin/zarify-backup
  install -m 0644 "$REL_DIR/deploy/server/zarify-backup.service" "$REL_DIR/deploy/server/zarify-backup.timer" /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable --now zarify-backup.timer >/dev/null
fi

log "cleaning up"
find "$ROOT/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | tail -n +6 | cut -d' ' -f2- |
  while read -r old; do [ "$old" = "$REL_DIR" ] || rm -rf "$old"; done
docker image prune -af --filter "until=168h" >/dev/null || true
docker builder prune -af --filter "until=168h" >/dev/null || true

log "done: https://$WEB_HOST and https://$API_HOST/v1"
