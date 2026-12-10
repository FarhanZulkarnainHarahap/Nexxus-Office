#!/usr/bin/env bash
set -euo pipefail
umask 077

source_dir=/opt/nexxus/9router
backup_dir=/opt/nexxus/backups/9router
container=nexxus-9router-gateway-1
recipient=CDC358DEA259380ABD55B54068D03BB3C5E5C146
gpg_home=/opt/nexxus/security/backup-gnupg
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
plain="$backup_dir/9router-$stamp.tar.gz"
encrypted="$plain.gpg"

mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
test -d "$source_dir/data"
test -f "$source_dir/.env"
test -f "$source_dir/compose.yml"
test -d "$gpg_home"

paused=0
cleanup() {
  rm -f "$plain"
  if [[ "$paused" == 1 ]]; then docker unpause "$container" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT

docker inspect "$container" >/dev/null
docker pause "$container" >/dev/null
paused=1
tar -C "$source_dir" -czf "$plain" -- data .env compose.yml
docker unpause "$container" >/dev/null
paused=0

gpg --homedir "$gpg_home" --batch --yes --trust-model always \
  --recipient "$recipient" --output "$encrypted" --encrypt "$plain"
(cd "$backup_dir" && sha256sum "$(basename "$encrypted")" > "$(basename "$encrypted").sha256")
(cd "$backup_dir" && sha256sum --check --quiet "$(basename "$encrypted").sha256")
test -s "$encrypted"
rm -f "$plain"
find "$backup_dir" -maxdepth 1 -type f -name '9router-*.tar.gz.gpg*' -mtime +14 -delete
printf 'Encrypted 9Router backup verified: %s\n' "$encrypted"

