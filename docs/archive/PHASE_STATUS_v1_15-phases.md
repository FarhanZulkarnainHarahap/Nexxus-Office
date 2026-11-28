# Phase Status

_Last updated: 2026-11-27_

| Label | Meaning |
|---|---|
| **Complete** | Implemented and verified (tests and/or visual). |
| **Implemented — verification BLOCKED** | Code is done, but live verification needs something only the owner can provide. |
| **Partial** | Some required parts are missing; listed in the Notes column. |

| Phase | Scope | Status | Evidence | Notes and gaps |
|---|---|---|---|---|
| 1–3 | Foundation: separate `web/` and `api/`, auth, data model, dashboard matching the reference, R3F office, Build Mode placement, Socket.IO | **Complete** | API tests (auth, authz, tasks, layout); screenshots | — |
| 4 | Production GLB furniture, CC0 + Blender pipeline, LOD | **Complete** | 75 assets in `web/public/models/manifest.json`; `docs/PHASE4_REPORT.md` | — |
| 5 | Premium three-floor Nexxus HQ (default office); original "Headquarters" kept | **Complete** | 26 rooms across L1–L3 including the Executive Terrace; ceilings toggle; every room reachable after the layout fixes recorded in `TEST_REPORT.md` | Employee workstation backup kept: `api/.dev-data/workstations-backup-1795751010938.json` |
| — | Draw-call optimisation | **Partial** | 1,404 → 582 (Low), ~1,970 → ~845 (Medium+) on HQ L1 | Target under 500 not reached; see `PERFORMANCE_REPORT.md` |
| 6 | Production anime characters | **Partial** | Nine distinct Meshy-generated characters (5 male, 4 female, batik/suits/casual) integrated with the office animations; `docs/CHARACTER_ASSET_REPORT.md`; screenshots in `docs/screenshots/characters/` | Hand pose tuning, no facial animation or hair physics, Appearance customisation UI not built, Meshy usage rights and employee names to be confirmed by the owner |
| 7 | Skeletal animation, state machine, navmesh and A*, reservations, daily life | **Complete, with limitations** | 22 clips; web navigation and clip tests; server simulation with reservations and a "sim" badge; pantry close-up verified | No spring bones or foot IK; `door_open` not auto-triggered; leaving a floor is not animated |
| 8 | Build Mode: rooms, doors, resize, materials, replacement, inspector, version history, rollback, navigation and exit validation, undo/redo | **Complete, with limitations** | Room CRUD API with validation and tests; inspector; unified undo/redo; layout history and rollback | No free-standing walls or per-window placement; room and object edits are last-write-wins (layout saves are version-checked) |
| — | Management pages: Employees (+ detail), Projects (+ detail), Tasks (+ detail), Activity, AI Settings, Company, Settings, Files, Notifications | **Complete** | All routes build and render; screenshots in `docs/screenshots/final/` | — |
| 9 | Live AI infrastructure: health, provider test, model discovery, capability detection | **Complete** | Connected to the owner's 9router (`<9router URL — configured in api/.env>`, 36 models discovered). Live probe on 2026-11-27: chat OK (1.7 s), streaming, JSON mode, tool calling and usage reporting all OK. Default model `cx/gpt-6.2-sol`. | — |
| 10 | Multi-agent PM orchestration with real tools | **Implemented — single-agent run verified live; multi-agent run not yet done** | Plan → questions → subtasks with dependencies → review → one correction round; real XLSX/CSV/ZIP/SVG/Markdown tools; tests with a test-only fake provider | A real single-employee task completed live (Researcher → `research-report.md`, about 20 s). A full PM plan → subtasks → review cycle has not yet been run live. |
| 11 | Worker completion: scheduled jobs, dead-letter queue, timeouts, monitoring, recovery | **Complete** | `scheduledFor` delays; `nexxus-dead-letter`; 15 min timeout; `GET /system/queues`; orphan recovery on startup | — |
| 12 | Real-time character synchronisation | **Complete, with limitations** | Server-authoritative state and position (`employee:status` events through Redis pub/sub to Socket.IO rooms); every client resolves the same targets | Walking is interpolated client-side (not frame-locked between clients); no automated multi-client test |
| 13 | AI Interior Designer | **Complete** | Rule-based, validated options from catalog assets; preview; approval required; transactional apply with snapshot rollback; tests | The AI explanation needs a configured provider |
| — | File attachments and deliverables | **Complete** | Upload (allowlist + magic bytes), authorised download, preview, deliverables linked to tasks; tests | Local-disk storage only |
| 14 | Performance and security audit | **Complete, with measurement limits** | `SECURITY_AUDIT.md` (6 issues fixed, `npm audit` clean); `PERFORMANCE_REPORT.md` | No real-GPU FPS measurement (SwiftShader only) |
| 15 | Tests, CI and deployment configs (no deployment) | **Complete, not executed remotely** | 44 API + 20 web tests passing; `.github/workflows/ci.yml`; `deploy/` (Nginx, systemd, compose, backup/restore); `DEPLOYMENT.md` | CI has not run (nothing pushed); `nginx -t` and the backup/restore drill not run here; nothing deployed (needs approval) |

## What the owner needs to do next

1. ~~Connect 9router~~ — done 2026-11-27.
2. **Create the nine VRoid characters** following `CHARACTER_ASSET_REPORT.md`. This completes Phase 6.
3. **Push to GitHub** to run CI (it also checks the Nginx config and compose file), then do a restore drill.
4. **Approve a deployment target.** `DEPLOYMENT.md` covers the steps; nothing will be deployed without approval.
