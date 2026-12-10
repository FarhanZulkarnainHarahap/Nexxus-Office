# Deployment Guide

_Last updated: 2026-11-27_

> **Status: nothing has been deployed.** Everything in `deploy/` is a template. The existing VPS (which runs 9router) has not been touched. Deploying needs the owner's approval and a domain.

## Topology

```
Browser ──HTTPS──► Nginx (TLS, limits, headers)
                    ├─ /                → web    Next.js standalone   127.0.0.1:3000
                    ├─ /api/            → api    Express 5            127.0.0.1:4000
                    └─ /socket.io/      → api    Socket.IO (WebSocket)
                   api, worker ──► PostgreSQL 18, Redis 7 (local only)
                   api, worker ──► 9router (OpenAI-compatible, server-side credentials only)
                   api, worker ──► /var/lib/nexxus/uploads (files and deliverables)
```

- Single origin, so the refresh cookie (`SameSite=Lax`, path `/api/v1/auth`) and CORS need no cross-site configuration.
- The web app and the API remain separately deployable. They can also go on different hosts, as long as they share a registrable domain (for the cookie).

| File | Purpose |
|---|---|
| `deploy/nginx/nexxus.conf` (+ `nexxus-proxy.conf`, `nexxus-security-headers.conf`) | Nginx site and snippets |
| `deploy/systemd/nexxus-{api,worker,web}.service` | Units for a host without Docker (hardened: `ProtectSystem=strict`, `MemoryMax`, …) |
| `deploy/docker-compose.prod.yml` | Same stack with Docker (ports bound to 127.0.0.1, migrations as a one-shot service) |
| `deploy/scripts/backup.sh`, `restore.sh` | PostgreSQL dump + uploads archive + SHA256SUMS; guarded restore |
| `.github/workflows/ci.yml` | Typecheck, lint, tests, audits, builds, Nginx/compose validation. **No deploy step.** |

## Option A: VPS without Docker (systemd)

Prerequisites:

- Node.js 20.19+ (22 LTS recommended; Node 20 reached end of life in April 2026).
- PostgreSQL 18 and Redis 7 (`maxmemory-policy noeviction`, AOF on), plus Nginx and certbot.
- A `nexxus` system user.

1. **Prepare directories.**
   ```bash
   sudo useradd -r -s /usr/sbin/nologin nexxus
   sudo mkdir -p /opt/nexxus/releases /var/lib/nexxus/uploads /etc/nexxus /var/backups/nexxus
   sudo chown -R nexxus:nexxus /opt/nexxus /var/lib/nexxus /var/backups/nexxus
   ```
2. **Create the database.**
   ```bash
   sudo -u postgres createuser -P nexxus
   sudo -u postgres createdb -O nexxus nexxus
   ```
3. **Create the environment files** (mode 600, owned by root).
   - `/etc/nexxus/api.env`: start from `api/.env.example`.
     - Set `NODE_ENV=production`, `FRONTEND_URL=https://office.example.com`, `DATABASE_URL`, `REDIS_URL`.
     - Generate two **different** random JWT secrets: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Production refuses the example values.
     - Set `STORAGE_LOCAL_DIR=/var/lib/nexxus/uploads`.
     - Set `ALLOW_REGISTRATION=false` for a private deployment (each sign-up creates a new company).
     - Set `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY` and `AI_DEFAULT_MODEL` for 9router.
   - `/etc/nexxus/web.env`: usually empty. The `NEXT_PUBLIC_*` values are baked in at build time.
4. **Build a release.** This can be on the server or in CI, with artifacts copied over.
   ```bash
   REL=/opt/nexxus/releases/$(date -u +%Y%m%d%H%M) && git clone --depth 1 <repo> $REL
   cd $REL/api && npm ci && npm run build && npm prune --omit=dev
   cd $REL/web && npm ci && NEXT_PUBLIC_API_URL=https://office.example.com/api/v1 \
       NEXT_PUBLIC_SOCKET_URL=https://office.example.com npm run build
   cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
   ```
5. **Migrate.** Back up first (see Backups). Then run `cd $REL/api && set -a && . /etc/nexxus/api.env && npx prisma migrate deploy`. Migrations are forward-only.
6. **First install only:** `npm run db:seed` (demo company, roles and catalog) or `npm run assets:sync` (catalog only). Run `npm run layout:hq` only if you want the Nexxus HQ layout.
7. **Switch and start.**
   ```bash
   sudo ln -sfn $REL /opt/nexxus/current
   sudo cp deploy/systemd/*.service /etc/systemd/system/ && sudo systemctl daemon-reload
   sudo systemctl enable --now nexxus-api nexxus-worker nexxus-web
   ```
8. **Configure Nginx and HTTPS** (next section).
9. **Smoke test.**
   - `curl -fsS https://office.example.com/api/v1/ready` should return `{"status":"ready"}`.
   - Sign in. Then, as an admin, use AI Settings → **Test provider**: it should show live chat, streaming, JSON and tool-calling results from 9router.

## Option B: Docker Compose

1. Create `deploy/.env.prod` (mode 600) with these variables:
   - `POSTGRES_PASSWORD`
   - `PUBLIC_ORIGIN=https://office.example.com`
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
   - `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, `AI_DEFAULT_MODEL`
2. Start the stack:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
   ```
   The `migrate` service runs `prisma migrate deploy` before the API and worker start.
3. Seed once:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod run --rm api npx prisma db seed
   ```
   The seed needs `tsx`, which is not in the runtime image. Alternatively, run the seed from a dev checkout against the production `DATABASE_URL` over an SSH tunnel.

## HTTPS (Let's Encrypt)

1. Point DNS (A/AAAA) for `office.example.com` at the server. Open ports 80 and 443.
2. Install the site with the TLS server block temporarily commented out, or use certbot's standalone mode:
   ```bash
   sudo cp deploy/nginx/nexxus-proxy.conf deploy/nginx/nexxus-security-headers.conf /etc/nginx/snippets/
   sudo mkdir -p /var/www/certbot
   sudo certbot certonly --webroot -w /var/www/certbot -d office.example.com
   ```
3. Edit `server_name` and certificate paths in `deploy/nginx/nexxus.conf`, then:
   ```bash
   sudo cp deploy/nginx/nexxus.conf /etc/nginx/sites-available/nexxus
   sudo ln -s /etc/nginx/sites-available/nexxus /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
4. Renewal: the certbot timer handles it. Add `--deploy-hook "systemctl reload nginx"`.
5. The HSTS header is enabled with `includeSubDomains`. Remove `includeSubDomains` if other subdomains are not HTTPS yet.

> The Nginx config could not be syntax-checked here (no nginx binary and no root in this environment). CI runs `nginx -t` against it with a throwaway certificate.

## Backups

**Nightly backup.** `deploy/scripts/backup.sh` writes `db.dump` (pg_dump custom format), `files.tar.gz` and `SHA256SUMS`, then applies retention. Example root crontab entry:

```cron
15 2 * * * set -a; . /etc/nexxus/api.env; STORAGE_DIR=/var/lib/nexxus/uploads BACKUP_DIR=/var/backups/nexxus /opt/nexxus/current/deploy/scripts/backup.sh >> /var/log/nexxus-backup.log 2>&1
```

- `pg_dump` must match the server's major version (18).
- Copy `/var/backups/nexxus` off the host (rsync or object storage). A backup on the same disk is not a backup.

**Restore.** `deploy/scripts/restore.sh <backup-folder>`:

1. Verifies the checksums.
2. Asks you to type the database name.
3. Runs `pg_restore --clean --single-transaction`.
4. Moves the current uploads folder aside instead of deleting it.

Prefer restoring into a new database first, verifying it, and then switching `DATABASE_URL`.

> **Partly verified.** The script logic was exercised with stub `pg_dump` and `pg_restore` commands: dump and archive written, checksums, retention pruning, a wrong confirmation aborting, a tampered dump rejected, and the old uploads moved aside on restore. A real backup/restore drill against PostgreSQL 18 has **not** been run, because pg_dump 18 is not available here and installing it was not permitted. Do a real drill into a scratch database **before** relying on these scripts.

## Rollback

| What | How |
|---|---|
| Application (systemd) | `sudo ln -sfn /opt/nexxus/releases/<previous> /opt/nexxus/current && sudo systemctl restart nexxus-api nexxus-worker nexxus-web`. Keep the last 3 releases. |
| Application (Docker) | Tag images per release (`build: … image: nexxus-api:<sha>`) and `up -d` the previous tag. |
| Database schema | Prisma migrations are forward-only. A schema rollback is a restore from the pre-migration backup (step 5), which loses writes made since. Plan migrations to be backward-compatible, so the previous release can run on the new schema. |
| Office layout | No redeploy needed: Company → Layout history → **Restore** (`POST /offices/:id/layout-versions/:v/rollback`). It creates a new version; nothing is lost. |
| Interior Designer change | Same layout rollback. Each approved proposal records its snapshot version. |

## Operations

| Check | Where |
|---|---|
| Liveness | `GET /api/v1/health` |
| Readiness (DB + Redis) | `GET /api/v1/ready` |
| Queue depth, failures, dead-letter | `GET /api/v1/system/queues` (admin) |
| Logs | `journalctl -u nexxus-api -u nexxus-worker -f` (pino JSON) |
| Provider health | AI Settings → Test provider (`POST /api/v1/ai/providers/:id/test`) |
| Password reset email, sign-in recovery | SMTP settings and `node dist/cli/set-login.js`: see [PASSWORD_RESET.md](PASSWORD_RESET.md) |

Scaling notes:

- The API is stateless (Socket.IO events fan out through Redis pub/sub), so more API instances can run behind Nginx, but Socket.IO then needs sticky sessions (`ip_hash`) or WebSocket-only transport.
- More workers can run in parallel; BullMQ handles concurrency.
- The simulation tick is a single job scheduler, which is safe with multiple workers.
