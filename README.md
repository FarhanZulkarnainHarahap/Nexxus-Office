# Nexxus — Virtual AI Office

Two independent applications:

| App | Path | Stack | Port |
|---|---|---|---|
| `nexxus-web` | `web/` | Next.js 16 (App Router), React 19, Tailwind 4, R3F/drei/postprocessing, Zustand, TanStack Query, Motion, Socket.IO client | 3000 |
| `nexxus-api` | `api/` | Express 5, TypeScript, Prisma 7 + PostgreSQL, Redis + BullMQ, Socket.IO, Zod, JWT | 4000 |
| worker | `api/src/workers` | BullMQ worker (separate process, same codebase as the API) | — |

The frontend never touches the database or AI credentials; it talks to the API over REST
(`/api/v1`) and Socket.IO only. Each app has its own `package.json`, `.env.example`, and `Dockerfile`.

## Running locally

### 1. Database + Redis

Either Docker (requires Docker Desktop WSL integration to be enabled):

```bash
docker compose up -d postgres redis
```

or, without Docker/root, the bundled dev services (real PostgreSQL 18 binaries + real Redis built from source on first run):

```bash
cd api && npm run dev:services      # keep running; data lives in api/.dev-data
```

### 2. API + worker

```bash
cd api
cp .env.example .env               # then generate the two JWT secrets (command in the file)
npx prisma migrate dev             # creates the schema
npm run db:seed                    # DEV-ONLY structural seed (see below)
npm run dev                        # API on :4000
npm run dev:worker                 # in another terminal
```

To let employees do real work, point the provider at your 9router (or any OpenAI-compatible) endpoint in `api/.env`:

```env
AI_PROVIDER_BASE_URL=https://<your-9router-host>/v1
AI_PROVIDER_API_KEY=<key>
AI_DEFAULT_MODEL=<model id exposed by 9router>
```

Without it, tasks and chat **fail with an explicit "No AI provider is configured" error** — nothing is simulated.

### 3. Web

```bash
cd web
cp .env.example .env.local
npm run dev                        # http://localhost:3000  (sign in: dev@nexxus.local / nexxus-dev-password)
```

### Tests

```bash
cd api && npm test                 # unit + integration (needs Postgres + Redis running)
cd web && npm test                 # unit tests (placement, walls, undo/redo)
cd api && npm run typecheck
cd web && npx tsc --noEmit && npm run lint && npm run build
```

## 3D asset pipeline (Phase 4)

```bash
python3 -I tools/assets/fetch_polyhaven.py models <ids…>        # CC0 sources → tools/assets/source (provenance recorded)
blender -b --python tools/assets/blender/process_polyhaven.py -- tools/assets/assets.json   # normalise + thumbnail + GLB
blender -b --python tools/assets/blender/build_custom.py --        # original custom models (reception desk, logo wall, …)
node tools/assets/publish.mjs                                       # Meshopt/WebP, LOD1, thumbnails, manifest.json
node tools/assets/publish-textures.mjs && node tools/assets/manifest-md.mjs
cd api && npm run assets:sync                                       # upsert the furniture catalog (non-destructive)
cd api && npm run layout:hq                                         # create the "Nexxus HQ" office (non-destructive)
```

Blender here is the Windows build driven from WSL (`/mnt/d/Aplication/blender.exe`, paths via `wslpath -w`).
See `web/public/models/ASSET_MANIFEST.md` (licences, sizes) and `docs/ASSET_RECOVERY_REPORT.md`.

Visual regression & performance capture (headless Chromium; needs web + API running):

```bash
node tools/screenshots/capture.mjs --out docs/screenshots/x overview floor2 floor3 night build place perf perfchars:2 perfstage
```

## Seed data vs. real data

`api/prisma/seed.ts` creates only structure: the dev user/company, 9 employee roles + employees, the
3-floor "Headquarters" office (rooms + furniture placements), the furniture catalog and two example projects
whose tasks are `PENDING`. It creates **no** activity, executions, deliverables or progress. Project
progress is always computed from real task completion; the Activity Feed shows only persisted events.
The premium "Nexxus HQ" (default office) is created separately by `npm run layout:hq`, and the
Executive Terrace by `npm run layout:terrace`. Both are no-ops when already applied and never touch other
offices (`layout:hq -- --rebuild` recreates Nexxus HQ itself, so back up first).

## Architecture decisions

- **Express 5, not Next API routes.** All business logic, auth and AI calls live in `api/`.
- **Auth:** 15-min JWT access token held in memory on the client; opaque refresh token in an
  httpOnly `SameSite=Lax` cookie scoped to `/api/v1/auth`, stored only as an HMAC hash, rotated on
  every use with family-wide revocation on reuse. Cookie endpoints require an `X-Requested-With`
  header (forces CORS preflight → strict origin allow-list) as CSRF defence. Argon2id hashing.
- **Jobs:** long AI work never runs inside HTTP handlers. `POST /tasks/:id/start` creates a
  `TaskExecution` and enqueues a BullMQ job (jobId = executionId → idempotent). The worker streams
  from the provider, polls for pause/cancel (aborting the request), stores logs/deliverables, and
  re-enqueues orphaned tasks on start-up (recovery).
- **Real-time:** the worker publishes event envelopes (with unique ids) on a Redis channel; the API
  relays them to Socket.IO rooms derived from the verified JWT (`company:<id>`, `user:<id>`). The
  client de-duplicates by id and refetches everything on (re)connect — the DB stays the source of truth.
- **AI providers:** `api/src/ai/providers` defines a provider interface with an OpenAI-compatible
  implementation (9router). Errors are normalised (`auth`, `rate_limited`, `timeout`, …) and drive
  retry decisions. Credentials exist only in the API's env; `/ai/providers` returns status only.
- **Office layout:** every object is an independent `OfficeObject` row (asset id, floor/room, x/y/z
  in meters, rotation, scale, materials). Full-layout saves are validated (ownership, assets, floor
  bounds), use optimistic concurrency (`baseVersion`), and write an `OfficeLayoutVersion` snapshot.
- **3D:** R3F scene rebuilt from the layout API. Isometric orthographic + free perspective cameras via
  camera-controls, Sims-style cutaway walls, glass partitions, shared materials, soft shadows, N8AO,
  restrained bloom, adaptive DPR and graphics presets.

## Current status

The record of what is finished, partial or blocked is `docs/PHASE_STATUS.md`. Other documents:

| Document | Contents |
|---|---|
| `docs/KNOWN_LIMITATIONS.md` | Verified limitations, and what is blocked on the owner |
| `docs/CHARACTER_ASSET_REPORT.md` | VRM character pipeline, licence, and VRoid steps for the nine role characters |
| `docs/TEST_REPORT.md` | Test, typecheck, lint, build and audit results |
| `docs/SECURITY_AUDIT.md` | Self-audit, fixes, residual risks |
| `docs/PERFORMANCE_REPORT.md` | Measured draw calls and triangles; measurement limits |
| `docs/DEPLOYMENT.md` | Nginx/systemd/compose templates, HTTPS, backups, rollback (nothing deployed) |
| `docs/PRODUCTION_READINESS.md`, `docs/IMPLEMENTATION_ROADMAP.md` | What is left before production, in order |

**Blocked on the owner:**

- ~~9router credentials~~: connected on 2026-11-27 (default model `cx/gpt-6.2-sol`).
- Nine VRoid role characters. Today the employees are palette variants of one licensed base model.
