#!/usr/bin/env bash
set -euo pipefail

model="${1:-}"
case "$model" in
  qwen3:4b|gemma3:4b|qwen2.5-coder:7b|qwen3:8b|deepseek-r1:8b) ;;
  *) echo "Model is not in the approved catalog" >&2; exit 2 ;;
esac

slug="${model//[:.]/-}"
work_dir=/opt/nexxus/9router/ollama-staging
status="$work_dir/$slug-pull.status"
pidfile="$work_dir/$slug-pull.pid"

if [[ -f "$pidfile" ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
  printf '%s pull is already running\n' "$model"
  exit 0
fi

rm -f "$status"
payload="$(printf '{"model":"%s","stream":false}' "$model")"
nohup curl --fail --silent --show-error --max-time 7200 \
  http://127.0.0.1:11434/api/pull \
  -H 'Content-Type: application/json' \
  -d "$payload" >"$status" 2>&1 &
printf '%s\n' "$!" > "$pidfile"
chmod 600 "$pidfile"
printf '%s pull started with PID %s\n' "$model" "$(cat "$pidfile")"
