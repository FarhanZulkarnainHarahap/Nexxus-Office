# Phase Status — Master Prompt v2 (76 sections)

_Source of requirements: `docs/NEXXUS_MASTER_PROMPT.md`. Previous 15-phase status: `docs/archive/PHASE_STATUS_v1_15-phases.md`._
_Last updated: 2026-11-28._

| Status | Meaning |
|---|---|
| **DONE** | Implemented and verified (tests and/or visual evidence) |
| **PARTIAL** | Some parts work; the gaps are listed |
| **TODO** | Not implemented yet |
| **BLOCKED** | Needs something outside this environment; the blocker is named |
| **DECISION** | Needs a CEO/owner decision or approval |

## Session checkpoint (resume here)

- **Last completed:**
  - Ten Meshy characters processed (`tools/characters/process.mjs`) and integrated with the office animations.
  - Mixamo GLB runtime support.
  - Mipmap seam fix.
  - Dev `SIMULATION_CLOCK`.
  - Section 6: the CEO model is the owner avatar and the Executive Assistant model is assigned to role "ceo".
  - Section 7: assets renamed (ceo.glb, executive-assistant.glb, administrative-assistant.glb).
  - Section 7: characters assigned **by employee id** (`Employee.modelUrl` and `avatarUrl`, via `npm run characters:assign`).
  - Section 8: portraits rendered from the actual models (Blender headless) into `web/public/avatars/`.
  - Section 8: initials removed from every `Avatar` usage; the fallback is a silhouette.
  - Sections 11–14, 18, 20 and 25: hover, select, double-click focus, right-click menu, press-and-hold/drag with spring follow and struggle animation, safe landing on the nearest walkable cell, recover animation, click-to-move with valid/invalid markers, "go to" directions using real layout spots without seat sharing, per-role bilingual reaction bubbles with cooldown, camera paused while pressing/dragging, "working in background" badge.
  - Drag verified in a real browser (`tools/screenshots/drag-test.mjs`, `docs/screenshots/interaction/`).
- **Next in dependency order:**
  1. Section 8 remainder: portraits in the activity feed, notifications and chat bubbles (once those surfaces show employees).
  2. (v3) Independent behaviour scheduler (server), then live workstation monitors, then persistence and sync of CEO directions (currently per-browser): `CharacterPosition` model, `PATCH /characters/:id/position`, socket broadcast (§59, §61). Then §19 WASD, §22 follow/gather, §26 interaction settings.
  3. Sections 50 and 51: To-Do.
  4. Sections 56 and 57: approvals and credential vault.
  5. Sections 35–43: Developer Workspace shell (file APIs, Monaco, Xterm read-only).
  6. Sections 27–31 and 44–45: OpenHands and Skyvern (blocked, see below).
- **Environment facts:**
  - WSL without sudo or Docker.
  - Embedded Postgres 18 and redis-memory-server (`cd api && npm run dev:services`).
  - 9router connected (`cx/gpt-6.2-sol`).
  - Blender 5.2 at `/mnt/d/Aplication/blender.exe` (headless works). Blender MCP has no 3D generators enabled.

## Prompt v3 (Production Readiness, Independent Character AI, Live Workstations, RTS): progress

| v3 § | Topic | Status | Evidence / next |
|---|---|---|---|
| 2 | Production readiness audit | DONE (first pass) | `PRODUCTION_READINESS_AUDIT.md`: weighted score ≈ 43/100, method defined first |
| 3–6, 29–31 | Independent behaviour, anti-sync, personalities, schedules, behaviour settings | TODO | Next: per-employee seeded utility scheduler with occupancy caps in `api/src/simulation/` plus a reproducible seed test |
| 7–15 | Real-work animation variation and live workstation monitors | TODO | CanvasTexture monitors driven by real task state |
| 16–17 | Selection bubble | DONE (browser-verified) | `docs/screenshots/rts/1-selected-bubble.png` |
| 18 | Private chat | PARTIAL | Bubble "Private Chat" opens the persistent per-employee conversation (AI Command, PostgreSQL); head speech-bubble for replies TODO |
| 19–26 | RTS controls (select, multi, box, M/S/H, waypoints, formation, priority) | PARTIAL (browser-verified) | `RTS_CHARACTER_CONTROL.md`; persistence and sync, cross-floor, furniture-click TODO |
| 27 | Drag preserved | DONE | Unchanged and coexists with RTS |
| 32–33 | Persistence and sync of positions/commands | TODO | — |
| 35 | Commercial licensing | DECISION | Payment gateway and activation model needed; no live payments without approval |

## Furniture interaction / IK fix (prompt "Critical character animation…")

| Item | Status | Evidence / next |
|---|---|---|
| Root-cause audit | DONE | `FURNITURE_INTERACTION_SYSTEM.md` (chair 0.72 m from the desk, no IK, `sit_idle` mapping, coffee anchor ignored the counter and stools, no prop) |
| Anchor system (workstation, counter appliance) | PARTIAL | `anchors.ts`; other furniture types TODO |
| Arm IK (two-bone, rig-agnostic) | DONE (unit-tested and visually verified) | `ik.ts`; foot and head IK only basic (head look-at) |
| Workstation routine (desynchronised typing/mouse/read/think) | DONE (visually verified) | No finger bones in the Meshy rigs |
| Coffee routine with cup prop | DONE (visually verified) | Calibrated per-bone grip TODO |
| Debug anchor overlay and calibration editor | TODO | §16–17 |

## Blockers and decisions (global)

| Id | Blocker | Affects | Needed from owner |
|---|---|---|---|
| B1 | **No Docker in this environment.** OpenHands (agent server plus sandboxed runtimes) and Skyvern are Docker/Python services. Untrusted generated code must not run on the host (section 62). | 27, 29–31, 36–43 (execution parts), 44–45, 47–48 (execution), 62, 69–72 | Enable Docker (Docker Desktop with WSL integration, or a Docker-capable host/VPS slice) and approve installing OpenHands and Skyvern |
| B2 | **Skyvern is AGPL-3.0.** Running it as a network service has licence obligations. | 44, 45 | Accept the AGPL obligations, or choose Playwright-only automation |
| B3 | **GitHub credentials** for clone/push/PR | 32, 40 | Provide a fine-grained token (stored in the vault, never in chat) when needed |
| B4 | **VPS access and approval** for infrastructure inspection or deployment | 66–67 | SSH access and explicit approval |
| B5 | **Meshy usage rights** depend on the plan the owner used | 6–7 | Confirm the plan |
| B6 | **Employee names vs. new character genders** (Aiko, Dewi, Sofia now male; Rafael now female) | 6, 8 | Rename or keep |
| B7 | **Facial expressions / blink:** Meshy GLBs have no morph targets or face bones | 15 | Accept no facial animation, or approve Blender shape-key work per character (manual-quality work) |

## Checklist (76 sections)

| § | Requirement | Status | Evidence / location | Gap / next action |
|---|---|---|---|---|
| 1 | Primary objective | PARTIAL | Office, AI employees, dashboard live | Interactive control, real coding/browser execution |
| 2 | Official repositories (OpenHands, Skyvern, Blender MCP) | BLOCKED | Blender MCP connected (no generators) | B1, B2 |
| 3 | Preserve architecture | DONE | Separate `web/` and `api/`; Express, Prisma, BullMQ, Socket.IO | Monaco, Xterm and GSAP not yet added (added when §36–38 start) |
| 4 | Project audit and baseline | PARTIAL | Earlier audits; tests: API 44, web 22 | Re-run the full baseline at each checkpoint |
| 5 | Project structure | PARTIAL | `web/`, `api/`, `tools/`, `deploy/`, `docs/` | `services/` and `workspaces/` come with §27/§44 |
| 6 | Ten unique characters | PARTIAL | 10 Meshy GLBs in `web/public/models/characters/<id>/`; `ceo` = owner avatar (`characters.json → owner`), `executive-assistant` = AI employee for role "ceo"; lineup screenshot verified | Hand-pose tuning; owner avatar not yet placed in the 3D office; B5, B6 |
| 7 | Character asset integration | PARTIAL | Sources preserved (`tools/characters/source/meshy/`); `tools/characters/process.mjs` (animation strip, skeleton validation, UV padding, WebP); suggested filenames used; mapping by employee id (`Employee.modelUrl`) | No facial rig (B7) |
| 8 | Character avatar system (portraits) | PARTIAL | 10 portraits, 512² transparent PNG + WebP (19–36 KB) in `web/public/avatars/`; `Avatar` shows portraits everywhere it is used (sidebar panel, directory, profile, tasks, projects, AI command, owner in top bar); silhouette fallback, no initials | Activity feed, notifications, chat and org chart don't show employee avatars yet; script done: `tools/characters/portrait.py` (run with Blender headless) |
| 9 | Animation library | PARTIAL | 22 code-authored retargeted clips (`clips.ts`) | Missing clips (turns, phone, handshake, prayer variants…); no IK |
| 10 | Interactive character control | TODO | — | Depends on 11, 12, 18, 19, 20 |
| 11 | Character selection | PARTIAL | Click select, hover ring and name, double-click camera focus, simplified box collider for raycasts | Outline shader; info card with room and floor |
| 12 | Pick up and drag | PARTIAL | Hold 220 ms or move 6 px; spring follow; 0.38 m lift; clamped to the floor; camera paused; landing on the nearest walkable cell; pointer-cancel and lost-capture handled; browser-verified | Touch tested only through pointer events (no device test); drag height and sensitivity settings (§26) |
| 13 | Drag and struggle animations | PARTIAL | `drag_struggle` (speed-scaled), `landing`, `recover` clips | Directional drag clips, arm-reach/leg-kick variants, hair/clothes recovery |
| 14 | Personalities and reactions | PARTIAL | Per-role pickup/release lines (ID/EN) with a 3.5 s cooldown (`interaction.ts`) | Per-character gesture variations (adjust glasses or tie) |
| 15 | Facial expressions | BLOCKED | No morph targets in the Meshy assets | B7 |
| 16 | Secondary motion | TODO | — | Assets have no hair or tie bones; at most body-inertia sway |
| 17 | Character physics | PARTIAL | Nav grid, wall and furniture blocking, dynamic cells | No Rapier; landing resolution comes with §12 |
| 18 | Click-to-move | PARTIAL | "Move here…" mode, floor raycast, nearest walkable cell, path check, green/red markers, Esc cancels | Path preview; cross-floor destinations; server validation |
| 19 | Manual control (WASD) | TODO | — | — |
| 20 | Character context menu | PARTIAL | Right-click menu: Talk, View profile, Assign task, Move here, Go to workstation / meeting / coffee / break / prayer, Return to schedule, Focus camera; unavailable actions disabled | Follow Me, Sit/Stand, Manual control (depend on §19/§22) |
| 21 | Furniture interaction | PARTIAL | Seats and interaction points, reservations in the simulation | Entry/exit points, drop previews |
| 22 | Follow and group movement | TODO | — | — |
| 23 | Character state machine | PARTIAL | Visual phases in `Character.tsx`; real task states in the API | Explicit 4-layer state model |
| 24 | Real AI task continuity | PARTIAL | Execution is server-side (BullMQ), independent of the UI | Verify with drag once §12 exists |
| 25 | Dialogue and emotes | PARTIAL | Speech bubbles for pickup, release and move reactions | Emote icons (approval, done, thinking); localisation setting |
| 26 | Interaction settings | TODO | — | — |
| 27 | OpenHands coding service | BLOCKED | — | B1 |
| 28 | 9router integration | PARTIAL | Live probe OK (chat, streaming, JSON, tools); one real task done | OpenHands/Skyvern compatibility (B1) |
| 29 | CodingProvider abstraction | TODO | — | Interface plus capability detection can be built before B1 |
| 30 | Programmer capabilities | PARTIAL | Code generation to a ZIP, clearly "not executed" | Real execution needs B1 |
| 31 | Supported stacks | BLOCKED | — | B1 |
| 32 | Project creation modes | PARTIAL | Safe ZIP inspection | GitHub import (B3), workspaces (B1) |
| 33 | Multi-agent software development | PARTIAL | PM plan → subtasks → review | Live multi-agent run not yet done |
| 34 | Software development workflow stages | PARTIAL | Task kinds, dependencies, review | Persistent milestone stages |
| 35 | Sidebar navigation | PARTIAL | 11 items | To-Do, Developer Workspace, Browser Workspace |
| 36 | Developer Workspace | TODO | — | Shell can be built; execution needs B1 |
| 37 | Monaco editor | TODO | — | — |
| 38 | Terminal (Xterm) | TODO | — | Agent terminal needs B1 |
| 39 | Live preview | BLOCKED | — | B1 |
| 40 | Git and GitHub | TODO | — | B3 for remote operations |
| 41 | Database explorer | TODO | — | Needs isolated project DBs (B1) |
| 42 | API explorer | TODO | — | Can be built against workspace previews or OpenAPI |
| 43 | Testing center | TODO | — | Execution needs B1 |
| 44 | Skyvern service | BLOCKED | — | B1, B2 |
| 45 | Browser automation abstraction | TODO | — | Playwright adapter possible without Docker (sandboxing needs care) |
| 46 | Data Entry capabilities | PARTIAL | Excel/CSV profiling, cleaning, validation, XLSX output | OCR, PDF invoices, web form filling |
| 47 | Data Entry execution pipeline | TODO | — | Needs §45 |
| 48 | Browser Workspace | TODO | — | — |
| 49 | Data Entry reports | PARTIAL | Cleaned XLSX with a Validation sheet | Full multi-sheet report |
| 50 | To-Do List | TODO | — | Fully implementable now |
| 51 | To-Do AI delegation | TODO | — | Uses the existing task and PM system |
| 52 | Unified AI tool registry | PARTIAL | `ROLE_TOOLS` + `assertTool` | Registry API and UI; OpenHands/Skyvern tools |
| 53 | AI Command integration | PARTIAL | Employee chat via 9router | Command → validated operation routing |
| 54 | Office simulation | PARTIAL | Server-side daily routine, reservations, "sim" labels | Make-coffee, talk-to-coworker, leaving the office |
| 55 | Build Mode and Interior Designer | PARTIAL | Placement, rooms, doors, undo/redo, history; proposals with approval | Walls and windows as objects |
| 56 | Human approval system | PARTIAL | Task approvals, Interior Designer approvals | Unified ApprovalRequest model and UI |
| 57 | Credential vault | TODO | — | Encrypted at rest, server-side only |
| 58 | Database implementation | PARTIAL | Existing models | New additive models per feature |
| 59 | Express API (new routes) | TODO | Existing API (63 paths) | Routes arrive with each feature |
| 60 | Background workers | PARTIAL | Retries, backoff, timeout, DLQ, recovery, scheduler | Coding and browser queues (B1), reminders |
| 61 | Real-time sync | PARTIAL | Authenticated rooms, event ids, dedupe, resync | New domains |
| 62 | Sandbox and security | BLOCKED | Tool allowlists, no host execution | B1 |
| 63 | Resource and cost management | PARTIAL | Token usage, daily budget | Workspace and browser limits |
| 64 | Performance | PARTIAL | `docs/PERFORMANCE_REPORT.md` | Character LOD, animation LOD |
| 65 | Software deliverables | PARTIAL | Real deliverable files and ZIP packaging | Full project export (B1) |
| 66 | Deployment center | PARTIAL | `deploy/` templates, CI | UI; adapters |
| 67 | VPS infrastructure | DECISION | — | B4 |
| 68 | Backup and recovery | PARTIAL | Scripts verified with stubs | Real PostgreSQL restore drill |
| 69 | Full-stack acceptance project | BLOCKED | — | B1 |
| 70 | Skyvern acceptance project | BLOCKED | — | B1, B2 |
| 71 | Character interaction acceptance | TODO | — | After §10–22 |
| 72 | Cross-system acceptance | BLOCKED | — | B1 (scenarios A, B, D); C, E and F later |
| 73 | Regression testing | PARTIAL | Typecheck, lint, tests, builds | E2E suite |
| 74 | Documentation set | PARTIAL | Existing docs | New docs per feature |
| 75 | Implementation priority | — | Followed by "Next" above | — |
| 76 | Final execution rules | — | Followed | — |
