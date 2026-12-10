#!/usr/bin/env bash
# Redeploy Nexxus Office on the VPS after new source has been synced into
# /opt/nexxus/nexxus-ai-office (api/, web/, deploy/).
#
#   sudo /opt/nexxus/nexxus-ai-office/deploy/scripts/redeploy-vps-office.sh
#
# Unlike activate-vps-office.sh this does NOT regenerate deploy/.env.prod, so
# values added to it later (SMTP, PUBLIC_VIEW_COMPANY_ID, ...) are kept.
# Steps: encrypted pre-migration database backup -> build images ->
# `up -d` (the migrate service runs `prisma migrate deploy` first) -> health check.
set -euo pipefail

app_dir=/opt/nexxus/nexxus-ai-office
env_file="$app_dir/deploy/.env.prod"
compose_file="$app_dir/deploy/docker-compose.vps.yml"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/opt/nexxus/backups/office-predeploy/$stamp"
plain_dump="$backup_dir/database.dump"
stage=initialization

on_error() {
  local code=$?
  rm -f "$plain_dump"
  echo "Office redeploy failed during: $stage (exit $code)." >&2
  exit "$code"
}
trap on_error ERR

[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -f "$env_file" ]] || { echo "Missing $env_file" >&2; exit 1; }
cd "$app_dir"

compose() { docker compose -f "$compose_file" --env-file "$env_file" "$@"; }

stage=preflight
docker network inspect nexxus-core_data >/dev/null
docker network inspect nexxus-9router_default >/dev/null
compose config --quiet

install -d -m 700 "$backup_dir"
trap 'rm -f "$plain_dump"' EXIT

echo "Creating a pre-migration database backup..."
stage=database_backup
docker run --rm --env-file "$env_file" -v "$backup_dir:/backup" postgres:18-alpine \
  sh -ec 'pg_dump --format=custom --no-owner --no-privileges --dbname="$DIRECT_URL" --file=/backup/database.dump'
chmod 600 "$plain_dump"
sha256sum "$plain_dump" >"$backup_dir/SHA256SUMS"

stage=backup_encryption
gpg_home=
recipient=
while IFS= read -r keybox; do
  candidate_home=$(dirname "$keybox")
  candidate_recipient=$(gpg --homedir "$candidate_home" --batch --with-colons --list-keys 2>/dev/null \
    | awk -F: '$1 == "fpr" { print $10; exit }')
  if [[ -n "$candidate_recipient" ]]; then
    gpg_home=$candidate_home
    recipient=$candidate_recipient
    break
  fi
done < <(find /root /home /opt/nexxus -type f -name pubring.kbx -print 2>/dev/null)

[[ -n "$recipient" ]] || { echo "No VPS backup encryption public key found." >&2; exit 1; }
gpg --homedir "$gpg_home" --batch --yes --trust-model always --recipient "$recipient" --encrypt \
  --output "$plain_dump.gpg" "$plain_dump"
[[ -s "$plain_dump.gpg" ]] || { echo "Encrypted backup file is empty." >&2; exit 1; }
sha256sum "$plain_dump.gpg" >"$backup_dir/SHA256SUMS.encrypted"
sha256sum -c "$backup_dir/SHA256SUMS.encrypted" >/dev/null
rm -f "$plain_dump"
trap - EXIT
trap on_error ERR
echo "Encrypted backup: $backup_dir"

echo "Building images..."
stage=container_build
compose build

echo "Applying migrations and restarting services..."
stage=migration_and_startup
compose up -d
compose logs --no-color migrate | tail -n 20

stage=health
for attempt in $(seq 1 40); do
  if curl -fsS --noproxy "*" --max-time 5 http://127.0.0.1:4000/api/v1/ready >/dev/null 2>&1 \
    && curl -fsS --noproxy "*" --max-time 5 -o /dev/null http://127.0.0.1:3000/; then
    break
  fi
  sleep 3
done
curl -fsS --noproxy "*" --max-time 10 http://127.0.0.1:4000/api/v1/ready >/dev/null
curl -fsS --noproxy "*" --max-time 10 -o /dev/null http://127.0.0.1:3000/
compose ps
trap - ERR
echo "Office redeploy complete: api ready, web serving."
