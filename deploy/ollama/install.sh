#!/usr/bin/env bash
set -euo pipefail
umask 027

staging=/opt/nexxus/9router/ollama-staging
install_dir=/opt/nexxus/ollama
data_dir=/opt/nexxus/data/ollama

test "$(id -u)" -eq 0
test -f "$staging/compose.yml"
docker network inspect nexxus-9router_default >/dev/null

install -d -o root -g root -m 0750 "$install_dir"
install -d -o root -g root -m 0700 "$data_dir"
install -o root -g root -m 0640 "$staging/compose.yml" "$install_dir/compose.yml"

cd "$install_dir"
docker compose pull ollama
docker compose up -d ollama

for _ in $(seq 1 30); do
  if docker inspect nexxus-ollama --format '{{.State.Health.Status}}' 2>/dev/null | grep -qx healthy; then
    break
  fi
  sleep 2
done

test "$(docker inspect nexxus-ollama --format '{{.State.Health.Status}}')" = healthy
docker inspect nexxus-ollama --format 'image={{.Image}} memory={{.HostConfig.Memory}} nano_cpus={{.HostConfig.NanoCpus}} restart={{.HostConfig.RestartPolicy.Name}}'
docker exec nexxus-ollama ollama --version
curl --fail --silent --show-error http://127.0.0.1:11434/api/version
printf '\nOllama CPU service is healthy and private on loopback.\n'
