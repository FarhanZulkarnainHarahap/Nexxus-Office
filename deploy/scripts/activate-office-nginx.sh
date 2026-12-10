#!/usr/bin/env bash
set -euo pipefail

candidate=/opt/nexxus/nexxus-ai-office/deploy/nginx-nexxus-office.conf
target=/etc/nginx/sites-available/nexxus
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup="${target}.pre-office-${stamp}"
reloaded=false
stage=initialization

[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -s "$candidate" ]] || { echo "Missing Nginx candidate." >&2; exit 1; }

rollback() {
  local code=$?
  if [[ -f "$backup" ]]; then
    cp -a "$backup" "$target"
    nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
  fi
  echo "Office Nginx cutover rolled back during $stage (exit $code)." >&2
  exit "$code"
}
trap rollback ERR

stage=loopback_web
curl -fsS --noproxy "*" --max-time 10 http://127.0.0.1:3000/ >/dev/null
stage=loopback_api
curl -fsS --noproxy "*" --max-time 10 http://127.0.0.1:4000/api/v1/ready >/dev/null

stage=nginx_install
cp -a "$target" "$backup"
install -m 644 -o root -g root "$candidate" "$target"
nginx -t
systemctl reload nginx
reloaded=true

# systemctl reload returns before every new Nginx worker is ready. Wait for
# the candidate virtual host instead of allowing an old graceful worker's 404
# to trigger a false rollback.
stage=office_web_reload
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  code=$(curl -sS --noproxy "*" --max-time 5 --resolve office.nexxusstudio.my.id:443:127.0.0.1 \
    -o /dev/null -w '%{http_code}' https://office.nexxusstudio.my.id/ || true)
  [[ "$code" == "200" ]] && break
  sleep 1
done
[[ "${code:-}" == "200" ]] || { echo "Office virtual host did not become ready (HTTP ${code:-none})." >&2; false; }

stage=office_web_https
curl -fsS --noproxy "*" --max-time 20 --resolve office.nexxusstudio.my.id:443:127.0.0.1 \
  https://office.nexxusstudio.my.id/ >/dev/null
echo "office_web_https=OK"
stage=office_api_https
curl -fsS --noproxy "*" --max-time 20 --resolve office.nexxusstudio.my.id:443:127.0.0.1 \
  https://office.nexxusstudio.my.id/api/v1/ready >/dev/null
echo "office_api_https=OK"
stage=api_origin_https
curl -fsS --noproxy "*" --max-time 20 --resolve api.nexxusstudio.my.id:443:127.0.0.1 \
  https://api.nexxusstudio.my.id/api/v1/health >/dev/null
echo "api_origin_https=OK"
stage=router_https
curl -fsS --noproxy "*" --max-time 20 --resolve router.nexxusstudio.my.id:443:127.0.0.1 \
  https://router.nexxusstudio.my.id/api/health >/dev/null
echo "router_https=OK"

trap - ERR
echo "Office Nginx cutover active; rollback saved at $backup."
