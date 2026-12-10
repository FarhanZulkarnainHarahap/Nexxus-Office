#!/usr/bin/env bash
set -euo pipefail

# Run as root on the provisioned VPS after database.env has been uploaded.
# The script reads existing server-side secrets and never prints their values.
app_dir=/opt/nexxus/nexxus-ai-office
bootstrap="$app_dir/deploy/database.env"
target="$app_dir/deploy/.env.prod"
router_key=/opt/nexxus/9router/client-api-key

[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -f "$bootstrap" ]] || { echo "Missing $bootstrap" >&2; exit 1; }
[[ -s "$router_key" ]] || { echo "Missing 9Router client API key." >&2; exit 1; }

set -a
# shellcheck disable=SC1090
. "$bootstrap"
set +a
: "${DATABASE_URL:?DATABASE_URL missing from database.env}"
: "${DIRECT_URL:=$DATABASE_URL}"

redis_id=$(docker ps --filter label=com.docker.compose.project=nexxus-core \
  --filter label=com.docker.compose.service=redis --format '{{.ID}}' | head -n1)
if [[ -z "$redis_id" ]]; then
  redis_id=$(docker ps --filter name=redis --format '{{.ID}}' | head -n1)
fi
[[ -n "$redis_id" ]] || { echo "Core Redis container not found." >&2; exit 1; }

redis_password=$(docker inspect "$redis_id" --format '{{range .Config.Env}}{{println .}}{{end}}' \
  | sed -n 's/^REDIS_PASSWORD=//p' | head -n1)
[[ -n "$redis_password" ]] || { echo "REDIS_PASSWORD not found in core Redis container." >&2; exit 1; }
redis_password_encoded=$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.stdin.read().rstrip("\n"), safe=""))' <<<"$redis_password")

access_secret=$(openssl rand -hex 48)
refresh_secret=$(openssl rand -hex 48)
router_api_key=$(cat "$router_key")

umask 077
cat >"$target" <<EOF
PUBLIC_ORIGIN=https://office.nexxusstudio.my.id
CORS_ORIGINS=https://nexxusstudio.my.id,https://www.nexxusstudio.my.id
DATABASE_URL=$DATABASE_URL
DIRECT_URL=$DIRECT_URL
REDIS_URL=redis://default:$redis_password_encoded@redis:6379
JWT_ACCESS_SECRET=$access_secret
JWT_REFRESH_SECRET=$refresh_secret
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=14
ALLOW_REGISTRATION=false
AI_PROVIDER_BASE_URL=http://gateway:20128/v1
AI_PROVIDER_API_KEY=$router_api_key
AI_DEFAULT_MODEL=ollama-local/gemma3:4b
AI_REQUEST_TIMEOUT_MS=180000
EXECUTION_EVENT_RETENTION_DAYS=30
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=/app/uploads
EOF
chmod 600 "$target" "$bootstrap"
chown root:root "$target" "$bootstrap"
unset redis_password redis_password_encoded access_secret refresh_secret router_api_key
echo "Production environment created at $target (values not displayed)."
