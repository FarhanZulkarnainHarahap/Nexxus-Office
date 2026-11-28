#!/usr/bin/env bash
# Nexxus restore — DESTRUCTIVE for the target database and storage directory.
#
#   DATABASE_URL=postgresql://.../nexxus STORAGE_DIR=/var/lib/nexxus/uploads \
#     deploy/scripts/restore.sh /var/backups/nexxus/20261127T020000Z
#
# Stop nexxus-api, nexxus-worker first. You must type the database name to confirm.
# Recommended: restore into a NEW empty database first, verify, then switch DATABASE_URL.
set -euo pipefail

src="${1:?usage: restore.sh <backup-folder>}"
: "${DATABASE_URL:?DATABASE_URL is required}"
STORAGE_DIR="${STORAGE_DIR:-/var/lib/nexxus/uploads}"

[[ -f "$src/db.dump" ]] || { echo "no db.dump in $src" >&2; exit 1; }
( cd "$src" && sha256sum --check --quiet SHA256SUMS ) || { echo "checksum verification FAILED" >&2; exit 1; }

dbname="${DATABASE_URL##*/}"; dbname="${dbname%%\?*}"
echo "This will OVERWRITE database '$dbname' and files in $STORAGE_DIR from $src."
read -r -p "Type the database name to continue: " answer
[[ "$answer" == "$dbname" ]] || { echo "aborted"; exit 1; }

echo "[restore] database"
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --dbname="$DATABASE_URL" "$src/db.dump"

if [[ -f "$src/files.tar.gz" ]]; then
  echo "[restore] files → $STORAGE_DIR (previous contents moved to $STORAGE_DIR.pre-restore-$$)"
  if [[ -d "$STORAGE_DIR" ]]; then mv "$STORAGE_DIR" "$STORAGE_DIR.pre-restore-$$"; fi
  mkdir -p "$STORAGE_DIR"
  tar -C "$STORAGE_DIR" -xzf "$src/files.tar.gz"
fi
echo "[restore] done. Run 'npx prisma migrate deploy' if the backup predates the current schema, then start the services."
