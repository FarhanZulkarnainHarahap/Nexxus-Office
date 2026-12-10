#!/usr/bin/env bash
# Move the Office database from Prisma Postgres to the `db` service of
# docker-compose.vps.yml (PostgreSQL 18 on this VPS).
#
#   deploy/scripts/move-db-from-prisma.sh --prepare  # add OFFICE_DB_PASSWORD, start the empty db
#   deploy/scripts/move-db-from-prisma.sh --check    # can Prisma be reached? (read-only)
#   deploy/scripts/move-db-from-prisma.sh            # copy, verify row counts, switch .env.prod
#   then: deploy/scripts/redeploy-vps-office.sh      # restart the app on the local database
#
# Needs docker access (root or the docker group). Nothing is deleted on the Prisma side; the
# final Prisma dump is kept in /opt/nexxus/backups/office-db/, and .env.prod is backed up before
# it is changed (the old URL stays as PRISMA_DIRECT_URL). Refuses to run if the local database
# already has tables.
set -euo pipefail

app_dir=/opt/nexxus/nexxus-ai-office
deploy_dir="$app_dir/deploy"
env_file="$deploy_dir/.env.prod"
compose_file="$deploy_dir/docker-compose.vps.yml"
out_dir=/opt/nexxus/backups/office-db
stamp=$(date -u +%Y%m%dT%H%M%SZ)
pg_image=postgres:18-alpine
mode=${1:-move}

# .env.prod is root-only; edits and reads of secret values happen inside a root container so
# no value passes through this shell, the process list or the terminal.
as_root() { docker run --rm -i -v "$deploy_dir:/d" -v "$out_dir:/out" -e STAMP="$stamp" "$pg_image" sh -ec "$1"; }
# Shell helper for those containers: value of KEY in .env.prod, surrounding quotes removed.
get_fn='get() { grep -m1 "^$1=" /d/.env.prod | cut -d= -f2- | sed -E "s/^\"(.*)\"$/\\1/; s/^'"'"'(.*)'"'"'$/\\1/"; }'
src_fn="$get_fn"'
SRC=$(get PRISMA_DIRECT_URL); [ -n "$SRC" ] || SRC=$(get DIRECT_URL); [ -n "$SRC" ] || SRC=$(get DATABASE_URL)
case "$SRC" in *@db:5432/*|"") echo "No Prisma source URL in .env.prod (already switched?)" >&2; exit 3;; esac'

compose() { docker compose -f "$compose_file" --env-file "$env_file" "$@"; }
local_psql() { compose exec -T db psql -U nexxus_office -d nexxus_office -v ON_ERROR_STOP=1 -Atq "$@"; }

# Row count of every table in schema public, "table|count" per line, sorted.
count_sql="select table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text
from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"

install -d -m 700 "$out_dir" 2>/dev/null || as_root 'chmod 700 /out'

case "$mode" in
  --prepare)
    as_root "$get_fn"'
      cp -p /d/.env.prod "/d/.env.prod.bak-$STAMP"
      if [ -z "$(get OFFICE_DB_PASSWORD)" ]; then
        pw=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d " \n")
        printf "\n# Local PostgreSQL (service db)\nOFFICE_DB_PASSWORD=%s\n" "$pw" >>/d/.env.prod
        echo "OFFICE_DB_PASSWORD added"
      else
        echo "OFFICE_DB_PASSWORD already set"
      fi
      if [ -z "$(get PRISMA_DIRECT_URL)" ]; then
        old=$(get DIRECT_URL); [ -n "$old" ] || old=$(get DATABASE_URL)
        case "$old" in *@db:5432/*|"") ;; *) printf "PRISMA_DIRECT_URL=%s\n" "$old" >>/d/.env.prod; echo "PRISMA_DIRECT_URL saved";; esac
      fi
      # Readable by the deploy group so `docker compose --env-file` works without sudo.
      chown 0:"$(stat -c %g /d)" /d/.env.prod "/d/.env.prod.bak-$STAMP"
      chmod 640 /d/.env.prod; chmod 600 "/d/.env.prod.bak-$STAMP"'
    compose up -d --wait db
    echo "Local database is up. Tables in it: $(local_psql -c "select count(*) from pg_tables where schemaname = 'public'")"
    ;;

  --check)
    as_root "$src_fn"'
      psql "$SRC" -Atc "select '"'"'prisma reachable, migrations applied: '"'"' || count(*) from public._prisma_migrations where finished_at is not null"'
    ;;

  move)
    compose up -d --wait db
    tables=$(local_psql -c "select count(*) from pg_tables where schemaname = 'public'")
    [[ "$tables" == "0" ]] || { echo "Local database already has $tables tables; refusing to overwrite." >&2; exit 1; }

    echo "1/4 Dumping Prisma Postgres..."
    as_root "$src_fn"'
      pg_dump "$SRC" --format=custom --no-owner --no-privileges --schema=public --file="/out/prisma-final-$STAMP.dump"
      chmod 600 "/out/prisma-final-$STAMP.dump"
      psql "$SRC" -Atc "'"$count_sql"'" >"/out/prisma-final-$STAMP.counts"'
    echo "    saved $out_dir/prisma-final-$stamp.dump"

    echo "2/4 Restoring into the local database..."
    restore_log=$(mktemp)
    as_root "cat /out/prisma-final-$stamp.dump" \
      | compose exec -T db pg_restore -U nexxus_office -d nexxus_office --no-owner --no-privileges 2>"$restore_log" || true
    unexpected=$(grep -i "error" "$restore_log" | grep -v -i -E 'schema "public" already exists|errors ignored on restore' || true)
    [[ -z "$unexpected" ]] || { echo "Restore reported errors (full log: $restore_log):" >&2; echo "$unexpected" >&2; exit 1; }

    echo "3/4 Verifying row counts..."
    local_counts=$(local_psql -c "$count_sql")
    prisma_counts=$(as_root "cat /out/prisma-final-$stamp.counts")
    if [[ "$local_counts" != "$prisma_counts" ]]; then
      echo "Row counts differ (prisma vs local):" >&2
      diff <(echo "$prisma_counts") <(echo "$local_counts") >&2 || true
      exit 1
    fi
    echo "    $(echo "$local_counts" | wc -l) tables, $(echo "$local_counts" | awk -F'|' '{s+=$2} END {print s}') rows, identical"

    echo "4/4 Pointing .env.prod at the local database..."
    as_root "$get_fn"'
      pw=$(get OFFICE_DB_PASSWORD); [ -n "$pw" ] || { echo "OFFICE_DB_PASSWORD missing; run --prepare first" >&2; exit 1; }
      cp -p /d/.env.prod "/d/.env.prod.bak-$STAMP"
      url="postgresql://nexxus_office:$pw@db:5432/nexxus_office"
      grep -v -E "^(DATABASE_URL|DIRECT_URL)=" /d/.env.prod >/d/.env.prod.new
      printf "DATABASE_URL=%s\nDIRECT_URL=%s\n" "$url" "$url" >>/d/.env.prod.new
      chown "$(stat -c %u:%g /d/.env.prod)" /d/.env.prod.new; chmod "$(stat -c %a /d/.env.prod)" /d/.env.prod.new
      mv /d/.env.prod.new /d/.env.prod'
    echo "Done. Next: deploy/scripts/redeploy-vps-office.sh (rebuild + restart on the local database)."
    ;;

  *) echo "Usage: $0 [--prepare|--check]" >&2; exit 2 ;;
esac
