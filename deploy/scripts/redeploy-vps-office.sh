#!/usr/bin/env bash
# Redeploy Nexxus Office on the VPS after new source has been synced into
# /opt/nexxus/nexxus-ai-office (api/, web/, deploy/).
#
#   deploy/scripts/redeploy-vps-office.sh     (root or a member of the docker group)
#
# Unlike activate-vps-office.sh this does NOT regenerate deploy/.env.prod, so
# values added to it later (SMTP, OFFICE_DB_PASSWORD, ...) are kept.
# Steps: pre-migration dump of the local `db` service -> build images ->
# `up -d` (the migrate service runs `prisma migrate deploy` first) -> health check.
# If the build fails nothing is restarted; the running containers stay as they were.
set -euo pipefail

app_dir=/opt/nexxus/nexxus-ai-office
env_file="$app_dir/deploy/.env.prod"
compose_file="$app_dir/deploy/docker-compose.vps.yml"
backup_dir=/opt/nexxus/backups/office-db
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dump="$backup_dir/predeploy-$stamp.dump"
stage=initialization

on_error() {
  local code=$?
  echo "Office redeploy failed during: $stage (exit $code)." >&2
  exit "$code"
}
trap on_error ERR

[[ -r "$env_file" ]] || { echo "Cannot read $env_file (run deploy/scripts/move-db-from-prisma.sh --prepare, or use sudo)." >&2; exit 1; }
cd "$app_dir"

compose() { docker compose -f "$compose_file" --env-file "$env_file" "$@"; }

stage=preflight
grep -q '^DATABASE_URL=.*@db:5432/' "$env_file" \
  || { echo "DATABASE_URL does not point at the local db service yet (see move-db-from-prisma.sh)." >&2; exit 1; }
docker network inspect nexxus-core_data >/dev/null
docker network inspect nexxus-9router_default >/dev/null
compose config --quiet

echo "Creating a pre-migration database dump..."
stage=database_backup
install -d -m 700 "$backup_dir" 2>/dev/null || true
compose up -d --wait db
(umask 077; compose exec -T db pg_dump -U nexxus_office -d nexxus_office --format=custom --no-owner --no-privileges >"$dump")
[[ -s "$dump" ]] || { echo "Database dump is empty." >&2; false; }
echo "Dump: $dump"

echo "Building images..."
stage=container_build
compose build

echo "Applying migrations and restarting services..."
stage=migration_and_startup
compose up -d --remove-orphans
compose logs --no-color migrate | tail -n 20

stage=health
for _ in $(seq 1 40); do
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
echo "Office redeploy complete: api ready (database + Redis), web serving."
