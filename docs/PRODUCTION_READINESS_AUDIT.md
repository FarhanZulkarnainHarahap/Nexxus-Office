# Production Readiness Audit

_2026-11-28 · Requirements: `docs/NEXXUS_MASTER_PROMPT.md` (76 sections) plus the v3 prompt (Production Readiness, Independent Character AI, Live Workstations and RTS Control). Detailed per-section status: `PHASE_STATUS.md`._

## Scoring method (defined before scoring)

Each area has a **weight**, and the weights add up to 100. Its **evidence level** maps to a factor:

| Evidence level | Factor | Meaning |
|---|---|---|
| Production ready | 1.00 | Tested, hardened, deployable, no known blockers |
| Implemented and tested | 0.75 | Automated tests and/or verified in a real browser or with a live provider |
| Implemented, unverified | 0.40 | Code exists; not proven end to end |
| Partial | 0.25 | Some mandatory parts exist |
| Not implemented / blocked | 0.00 | Includes anything tested only with mock providers |

Area score = weight × factor. Where an area mixes levels, the factor is the weighted mix stated in the notes, rounded down. **Planned work, mock-provider tests and documentation alone score zero.**

## Assessment

| # | Area | Weight | Evidence | Factor | Score | Notes |
|---|---|---|---|---|---|---|
| 1 | Core platform: auth, API, database, workers, real-time | 15 | Implemented and tested | 0.75 | 11.3 | 45 API tests; refresh rotation, tenant isolation, DLQ, recovery; not load-tested or deployed |
| 2 | Security | 10 | Partial / tested parts | 0.40 | 4.0 | Self-audit with 6 fixes and `npm audit` clean; **no credential vault, no execution sandbox, no external review, no CSP** |
| 3 | 3D office and Build Mode | 10 | Implemented and tested | 0.75 | 7.5 | 3-floor HQ, reachability fixed, undo/redo, history and rollback; known SwiftShader black-frame issue unverified on a GPU |
| 4 | Characters and animation | 10 | Partial | 0.50 | 5.0 | 10 distinct Meshy characters, portraits, 25 retargeted clips; **hand-pose drift, no facial animation, no IK** |
| 5 | Character interaction and RTS control | 8 | Tested in a browser, not persisted | 0.45 | 3.6 | Select, bubble, drag, M/S/H, waypoints, box select, formation; **per-browser only, no server sync, no cross-floor commands** |
| 6 | Independent autonomous behaviour | 6 | Partial | 0.25 | 1.5 | Server routine with staggered slots and reservations; **no per-employee utility AI, needs or occupancy caps yet** |
| 7 | Live workstation monitors | 5 | Not implemented | 0 | 0 | — |
| 8 | Real AI execution (9router) | 8 | Live-tested (single agent) | 0.60 | 4.8 | Capability probe plus one real task with a deliverable; **multi-agent project not yet run live** |
| 9 | Coding agent (OpenHands) and Developer Workspace | 8 | Blocked | 0 | 0 | B1: no Docker for sandboxed execution |
| 10 | Browser automation (Skyvern) and Data Entry pipeline | 6 | Partial | 0.15 | 0.9 | Real XLSX/CSV cleaning only; B1 and B2 |
| 11 | Management UI, files, approvals, To-Do | 6 | Mixed | 0.50 | 3.0 | All pages and the file pipeline work; **To-Do module missing; approvals not unified** |
| 12 | Commercial licensing and payments | 4 | Not implemented | 0 | 0 | Needs CEO decisions (payment provider, licence server); no live payments without approval |
| 13 | Operations: deployment, backups, CI, monitoring | 4 | Partial | 0.30 | 1.2 | Templates and scripts; **CI never run, no real restore drill, no monitoring** |
| | **Total** | **100** | | | **42.8** | |

**Verified production readiness: ≈ 43 / 100.**

- Score at the start of the v3 session: ≈ 41.
- Change: area 5 rose from 0.25 to 0.45 after the RTS controls and the interaction bubble were verified in a browser.

## Biggest blockers to production

1. **Docker / sandbox (B1):** without it there is no OpenHands, Skyvern, Developer Workspace execution or untrusted-code isolation (areas 2, 9, 10).
2. **Credential vault and unified approvals:** both needed before any external automation (areas 2, 11).
3. **Persistence and sync of character directions, plus the independent behaviour scheduler** (areas 5, 6).
4. **Live workstation monitors** (area 7).
5. **Licensing/payment decisions** (area 12): which payment gateway, a licence server or offline activation, and BYOK policy.
6. **Real deployment drill:** CI run, PostgreSQL restore drill, monitoring (area 13).

## Required CEO decisions

- Enable Docker (Docker Desktop with WSL integration, or a Docker host) and approve installing OpenHands and Skyvern (AGPL-3.0).
- Payment gateway for one-time licences (for example Midtrans or Xendit) and whether activation is online or offline. No live payments will be enabled without approval.
- Confirm the Meshy plan (character asset rights).

## Estimated remaining effort (engineering days, rough)

| Work | Effort |
|---|---|
| Direction persistence and sync, plus the autonomous scheduler with needs and occupancy caps | 3–4 d |
| Live workstation monitors (canvas textures driven by task events) | 2–3 d |
| To-Do module and delegation; unified approvals; credential vault | 5–7 d |
| OpenHands integration and Developer Workspace (after B1) | 10–15 d |
| Skyvern/Playwright Data Entry pipeline and Browser Workspace (after B1 and B2) | 8–12 d |
| Licensing and payments (after the decisions) | 5–8 d |
| Hardening: CSP, external review, monitoring, restore drill, load tests | 4–6 d |
