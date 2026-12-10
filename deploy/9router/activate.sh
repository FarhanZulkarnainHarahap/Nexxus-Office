#!/usr/bin/env bash
set -euo pipefail

cd /opt/nexxus/9router
test -f .env
test -f compose.yml
test -f nginx-nexxus.conf
docker compose -f compose.yml config --quiet
docker compose -f compose.yml pull
docker compose -f compose.yml up -d

for _ in $(seq 1 30); do
  if curl --fail --silent http://127.0.0.1:20128/api/health >/dev/null; then break; fi
  sleep 2
done
curl --fail --silent http://127.0.0.1:20128/api/health >/dev/null

install -o root -g root -m 0644 nginx-nexxus.conf /etc/nginx/sites-available/nexxus
if [[ -f NEXXUS_9ROUTER_HYBRID_PROGRESS.md ]]; then
  install -o root -g root -m 0644 NEXXUS_9ROUTER_HYBRID_PROGRESS.md /opt/nexxus/docs/NEXXUS_9ROUTER_HYBRID_PROGRESS.md
fi
nginx -t
systemctl reload nginx
echo "9Router is healthy on loopback and Nginx has been reloaded."

