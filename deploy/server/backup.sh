#!/bin/bash
# Nightly backup (zarify-backup.timer): a database dump and every uploaded file to Selectel Object Storage.
# Settings in /srv/zarify/env/backup.env (written by the deploy workflow): rclone's OPS remote and BACKUP_BUCKET.
#
# Restore a dump:  docker exec -i zarify-postgres pg_restore -U zarify -d zarify --clean --if-exists < db-....dump
set -euo pipefail
ENV_FILE=/srv/zarify/env/backup.env
DIR=/srv/zarify/backups
BUCKET=$(sed -n 's/^BACKUP_BUCKET=//p' "$ENV_FILE")
: "${BUCKET:?BACKUP_BUCKET is not set in $ENV_FILE}"

mkdir -p "$DIR"
ts=$(date -u +%Y-%m-%dT%H%M%SZ)
docker exec zarify-postgres pg_dump -U zarify -d zarify -Fc > "$DIR/db-$ts.dump.part"
mv "$DIR/db-$ts.dump.part" "$DIR/db-$ts.dump"

rclone() {
  docker run --rm --env-file "$ENV_FILE" -v "$DIR:/backups:ro" -v /srv/zarify/data/uploads:/uploads:ro \
    rclone/rclone:1 "$@"
}
rclone copyto "/backups/db-$ts.dump" "ops:$BUCKET/backups/db/db-$ts.dump"
# Uploads have random names and are never changed: copy new ones, never delete.
rclone copy /uploads "ops:$BUCKET/backups/uploads"
rclone delete "ops:$BUCKET/backups/db" --min-age 30d

find "$DIR" -name 'db-*.dump' -mtime +3 -delete
echo "backup db-$ts done"
