# Implementation Roadmap

_Last updated: 2026-11-27. See `PHASE_STATUS.md` for what is done today._

The remaining work is ordered by what unblocks the most. Effort is a rough size: S (hours), M (1–2 days), L (a week).

## 1. Unblock with the owner (nothing else can substitute)

| # | Item | Who | Effort | Unblocks |
|---|---|---|---|---|
| 1.1 | ~~Configure 9router credentials and run Test provider~~ — **done 2026-11-27** | Owner | S | Phase 9 verification and every real AI task |
| 1.2 | Run one real project end to end (PM plan → subtasks → deliverables → review). Record model and JSON/tool-calling behaviour. | Owner + dev | M | Phase 10 verification; prompt tuning |
| 1.3 | Create nine VRoid characters (`CHARACTER_ASSET_REPORT.md`) | Owner | M | Phase 6 completion |
| 1.4 | Push to GitHub and let CI run | Owner | S | CI validation, `nginx -t`, compose config |
| 1.5 | Choose a domain and deployment target; approve the deploy | Owner | S | Production |

## 2. Before production (engineering)

| # | Item | Effort | Why |
|---|---|---|---|
| 2.1 | Backup → restore drill into a scratch DB (PostgreSQL 18) | S | Scripts are untested against a real server |
| 2.2 | Upgrade Docker images and the runtime to Node 22 LTS after CI passes on 22 | S | Node 20 is end-of-life |
| 2.3 | Password reset, email verification, optional MFA | M | Required before open registration |
| 2.4 | Strict Content-Security-Policy for the web app | S | Defence in depth (test R3F `blob:` workers) |
| 2.5 | Parse XLSX/DOCX/PDF in a memory- and time-limited child process | M | Residual DoS risk from document parsers |
| 2.6 | Malware scanning of uploads (ClamAV) | M | Files are shared between users |
| 2.7 | Playwright E2E assertion suite (login, task create/start, upload, Build Mode edit + undo, rollback) | M | Today the browser checks are screenshots only |
| 2.8 | Real-GPU performance run (integrated and discrete GPU, 1920 and 1366) | S | FPS cannot be measured headless |

## 3. Product quality

| # | Item | Effort |
|---|---|---|
| 3.1 | Draw calls under 500 on HQ floors: merge static furniture per room/material, atlas small props, hide off-screen floors' decor | M |
| 3.2 | Spring bones on cloned characters (per-clone `VRMSpringBoneManager`, LOD-gated) | S |
| 3.3 | Foot IK / foot locking and stair-step alignment | M |
| 3.4 | Auto `door_open` when a path crosses a door; animated elevator departure | S |
| 3.5 | Mid-walk re-planning and simple local avoidance between characters | M |
| 3.6 | Free-standing wall tool and per-window placement in Build Mode | L |
| 3.7 | Optimistic concurrency for room and object edits (`baseVersion` on every mutation, conflict UI) | M |
| 3.8 | S3-compatible storage driver | M |
| 3.9 | Code execution sandbox for the programmer and QA roles (isolated container, no network, CPU/memory/time limits). Requires a security review and the owner's approval. | L |
| 3.10 | Web research tool for the researcher (allowlisted fetch with citations) | M |

## Order of work

Do 1.1–1.2 first, because real model behaviour will change prompts and schemas. Then 2.1–2.2 and 1.4–1.5 for a first private deployment. Then section 3 as product priorities dictate.
