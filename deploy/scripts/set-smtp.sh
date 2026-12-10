#!/usr/bin/env bash
# Configure outgoing mail (password reset links) for Nexxus Office on the VPS.
# Defaults are for Resend (https://resend.com): SMTP host smtp.resend.com, user "resend",
# password = a Resend API key. The key is typed at a hidden prompt; it never appears on the
# command line, in shell history or in the process list.
#
#   /opt/nexxus/nexxus-ai-office/deploy/scripts/set-smtp.sh     (root or the docker group)
#
# Writes SMTP_* and MAIL_FROM into deploy/.env.prod (after a backup) and restarts api + worker.
set -euo pipefail

app_dir=/opt/nexxus/nexxus-ai-office
env_file="$app_dir/deploy/.env.prod"
compose_file="$app_dir/deploy/docker-compose.vps.yml"
compose() { docker compose -f "$compose_file" --env-file "$env_file" "$@"; }

read -r -p "SMTP host [smtp.resend.com]: " host; host=${host:-smtp.resend.com}
read -r -p "SMTP port [465]: " port; port=${port:-465}
[[ "$port" =~ ^[0-9]+$ ]] || { echo "Port must be a number." >&2; exit 1; }
secure=false; [[ "$port" == 465 ]] && secure=true
read -r -p "SMTP user [resend]: " user; user=${user:-resend}
read -r -s -p "SMTP password (for Resend: the API key, starts with re_) - hidden: " pass; echo
[[ -n "$pass" ]] || { echo "No password entered; nothing changed." >&2; exit 1; }
echo "Sender address. Without a verified domain in Resend use the default; it only"
echo "delivers to the email address of your own Resend account."
read -r -p "From [Nexxus Office <onboarding@resend.dev>]: " from; from=${from:-Nexxus Office <onboarding@resend.dev>}

for v in "$host" "$user" "$pass" "$from"; do
  [[ "$v" != *'"'* && "$v" != *$'\n'* ]] || { echo "Values must not contain double quotes or newlines." >&2; exit 1; }
done

# .env.prod is root-owned: edit it inside a root container, passing the values on stdin.
printf '%s\n' "SMTP_HOST=$host" "SMTP_PORT=$port" "SMTP_SECURE=$secure" "SMTP_USER=$user" "SMTP_PASS=$pass" "MAIL_FROM=\"$from\"" \
  | docker run --rm -i -v "$app_dir/deploy:/d" postgres:18-alpine sh -ec '
      stamp=$(date -u +%Y%m%dT%H%M%SZ)
      cp -p /d/.env.prod "/d/.env.prod.bak-$stamp"; chmod 600 "/d/.env.prod.bak-$stamp"
      grep -v -E "^(SMTP_HOST|SMTP_PORT|SMTP_SECURE|SMTP_USER|SMTP_PASS|MAIL_FROM)=" /d/.env.prod >/d/.env.prod.new
      cat >>/d/.env.prod.new
      chown "$(stat -c %u:%g /d/.env.prod)" /d/.env.prod.new; chmod "$(stat -c %a /d/.env.prod)" /d/.env.prod.new
      mv /d/.env.prod.new /d/.env.prod'
unset pass
echo "Saved. Restarting api and worker..."
compose up -d api worker >/dev/null
for _ in $(seq 1 40); do
  curl -fsS --max-time 5 http://127.0.0.1:4000/api/v1/ready >/dev/null 2>&1 && break
  sleep 3
done
curl -fsS --max-time 10 http://127.0.0.1:4000/api/v1/ready >/dev/null
echo "Done. Test it: open /forgot-password on the site and request a link for your sign-in email."
