#!/usr/bin/env bash
set -euo pipefail

test "$(id -u)" -eq 0
docker inspect nexxus-ollama >/dev/null
docker exec nexxus-ollama ollama pull llama3.2:3b
docker exec nexxus-ollama ollama show llama3.2:3b
curl --fail --silent --show-error http://127.0.0.1:11434/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"model":"llama3.2:3b","messages":[{"role":"user","content":"Reply with exactly: OLLAMA_OK"}],"stream":false,"keep_alive":0,"options":{"num_ctx":4096,"num_predict":16,"temperature":0}}'
printf '\nFirst model live inference completed.\n'
