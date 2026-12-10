#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"

if [[ -e .env ]]; then
  echo "Refusing to replace existing .env" >&2
  exit 1
fi

dashboard_password="$(openssl rand -base64 36 | tr -d '\n')"
{
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 48)"
  printf 'INITIAL_PASSWORD=%s\n' "$dashboard_password"
  printf 'API_KEY_SECRET=%s\n' "$(openssl rand -hex 48)"
  printf 'MACHINE_ID_SALT=%s\n' "$(openssl rand -hex 32)"
} > .env
printf '%s\n' "$dashboard_password" > dashboard-initial-password
unset dashboard_password
chmod 600 .env dashboard-initial-password
mkdir -p data
chmod 700 data
echo "Secrets created without printing values. Retrieve the initial password locally over SSH, then delete dashboard-initial-password after changing it."

