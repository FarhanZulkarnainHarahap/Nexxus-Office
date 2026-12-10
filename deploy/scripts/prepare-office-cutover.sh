#!/usr/bin/env bash
set -euo pipefail

app_dir=/opt/nexxus/nexxus-ai-office
compose_file="$app_dir/deploy/docker-compose.vps.yml"
env_file="$app_dir/deploy/.env.prod"
recovery_dir="$app_dir/deploy/recovery"

[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }

cd "$app_dir"
docker compose -f "$compose_file" --env-file "$env_file" up -d --force-recreate worker

latest_backup=$(find /opt/nexxus/backups/office-predeploy -mindepth 2 -maxdepth 2 \
  -type f -name database.dump.gpg -printf '%T@ %h\n' 2>/dev/null | sort -nr | head -n1 | cut -d' ' -f2-)
[[ -n "$latest_backup" ]] || { echo "No encrypted Office pre-deployment backup found." >&2; exit 1; }

install -d -m 700 -o nexxusadmin -g nexxusadmin "$recovery_dir"
install -m 600 -o nexxusadmin -g nexxusadmin "$latest_backup/database.dump.gpg" "$recovery_dir/database.dump.gpg"
install -m 600 -o nexxusadmin -g nexxusadmin "$latest_backup/SHA256SUMS" "$recovery_dir/SHA256SUMS"
install -m 600 -o nexxusadmin -g nexxusadmin "$latest_backup/SHA256SUMS.encrypted" "$recovery_dir/SHA256SUMS.encrypted"

docker compose -f "$compose_file" --env-file "$env_file" ps
echo "Encrypted recovery artifact staged from $(basename "$latest_backup")."
