#!/usr/bin/env bash
set -euo pipefail

staging=/opt/nexxus/9router/ollama-staging
test "$(id -u)" -eq 0
test -f "$staging/collect-metrics.py"
test -f "$staging/nexxus-ollama-metrics.service"
test -f "$staging/nexxus-ollama-metrics.timer"

install -d -o root -g nexxusadmin -m 0750 /opt/nexxus/metrics/ollama
install -o root -g root -m 0755 "$staging/collect-metrics.py" /opt/nexxus/scripts/collect-ollama-metrics.py
install -o root -g root -m 0644 "$staging/nexxus-ollama-metrics.service" /etc/systemd/system/nexxus-ollama-metrics.service
install -o root -g root -m 0644 "$staging/nexxus-ollama-metrics.timer" /etc/systemd/system/nexxus-ollama-metrics.timer
systemctl daemon-reload
systemctl enable --now nexxus-ollama-metrics.timer
systemctl start nexxus-ollama-metrics.service

before="$(curl --fail --silent http://127.0.0.1:11434/api/tags)"
docker restart nexxus-ollama >/dev/null
for _ in $(seq 1 60); do
  if [[ "$(docker inspect nexxus-ollama --format '{{.State.Health.Status}}' 2>/dev/null || true)" == healthy ]]; then
    break
  fi
  sleep 2
done
test "$(docker inspect nexxus-ollama --format '{{.State.Health.Status}}')" = healthy
after="$(curl --fail --silent http://127.0.0.1:11434/api/tags)"

python3 - "$before" "$after" <<'PY'
import json, sys
before = {model["name"] for model in json.loads(sys.argv[1]).get("models", [])}
after = {model["name"] for model in json.loads(sys.argv[2]).get("models", [])}
if before != after:
    raise SystemExit(f"Model persistence mismatch: before={sorted(before)} after={sorted(after)}")
print(f"Restart recovery verified for models: {', '.join(sorted(after))}")
PY

systemctl is-active nexxus-ollama-metrics.timer
test -s /opt/nexxus/metrics/ollama/current.json
stat -c 'metrics=%n mode=%a bytes=%s' /opt/nexxus/metrics/ollama/current.json
