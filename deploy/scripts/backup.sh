#!/usr/bin/env bash
# Nexxus backup: PostgreSQL (custom-format dump) + uploaded/deliverable files + checksums.
#
#   DATABASE_URL=postgresql://... STORAGE_DIR=/var/lib/nexxus/uploads BACKUP_DIR=/var/backups/nexxus \
#     RETENTION_DAYS=14 deploy/scripts/backup.sh
#
# Requires pg_dump with the SAME major version as the server (PostgreSQL 18).
# Schedule with cron/systemd timer (example in docs/DEPLOYMENT.md). Copy backups off the host.
set -euo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
STORAGE_DIR="${STORAGE_DIR:-/var/lib/nexxus/uploads}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/nexxus}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="$BACKUP_DIR/$stamp"
mkdir -p "$dest"

echo "[backup] database → $dest/db.dump"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$dest/db.dump"

if [[ -d "$STORAGE_DIR" ]]; then
  echo "[backup] files $STORAGE_DIR → $dest/files.tar.gz"
  tar -C "$STORAGE_DIR" -czf "$dest/files.tar.gz" .
else
  echo "[backup] WARNING: storage dir $STORAGE_DIR not found; files not backed up" >&2
fi

( cd "$dest" && sha256sum ./* > SHA256SUMS )
pg_restore --list "$dest/db.dump" > /dev/null   # sanity: archive is readable
echo "$stamp" > "$BACKUP_DIR/LATEST"
echo "[backup] done: $dest ($(du -sh "$dest" | cut -f1))"

# Retention: delete backup folders older than RETENTION_DAYS (only timestamped folders).
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*T*Z' -mtime "+$RETENTION_DAYS" -print -exec rm -rf {} +
