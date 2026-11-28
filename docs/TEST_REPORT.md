# Test Report

_Last run: 2026-11-27, WSL2 Ubuntu 24.04, Node 20.20.2, embedded PostgreSQL 18 + redis-memory-server_

Every result below comes from real runs in this environment. Nothing is extrapolated.

## Summary

| Suite | Command | Result |
|---|---|---|
| API: unit, integration and Phase 6+ | `cd api && npm test` | **44 / 44 passed** (3 files) |
| Web: office systems, navigation and animation | `cd web && npm test` | **20 / 20 passed** (2 files) |
| API typecheck | `cd api && npm run typecheck` | Pass |
| Web typecheck | `cd web && npx tsc --noEmit` | Pass |
| Web lint (ESLint + React Compiler rules) | `cd web && npx eslint` | Pass (0 errors, 0 warnings) |
| Web production build | `cd web && npm run build` | Pass (15 routes; `[id]` routes partially prerendered) |
| API production compile | `npx tsc -p tsconfig.build.json` | Pass |
| Dependency audit | `npm audit --omit=dev` | api: 0 (after overrides), web: 0 |
| Prisma | `prisma validate`, `prisma migrate status` | Valid, up to date (5 migrations) |
| Visual verification | `tools/screenshots/capture.mjs` | See "Visual verification" below |

The integration tests run against the real dev PostgreSQL and Redis. Each run registers a throwaway company and deletes it afterwards. **No database reset is performed**, and existing offices and employees are untouched.

## API tests (44)

**Auth and security (`api.test.ts`):**

- httpOnly refresh cookie scoped to the auth path;
- duplicate registration and weak passwords rejected;
- self-service registration can be disabled (`ALLOW_REGISTRATION=false`);
- CSRF header required on refresh;
- refresh rotation with reuse detection;
- current user;
- unauthenticated access blocked;
- cross-company access blocked;
- credentials never exposed;
- readiness;
- JSON 404s.

**Projects and tasks:**

- employee creation;
- progress derived from real task completion;
- idempotency keys;
- dependency blocking;
- queue, pause and cancel.

**Office layout:**

- office with a first floor;
- validated and versioned layout saves;
- object place, move and delete with bounds checks;
- door data in layouts;
- production asset catalog with licence and interaction metadata;
- legacy alias ids.

**Phase 6+ (`phase6.test.ts`):**

- **Files:** valid CSV upload; disallowed and spoofed content rejected; name sanitising (no traversal); authorised download only; another company's file not accessible.
- **Company:** settings validation and default office.
- **Rooms:** geometry validation and door requirement.
- **Interior Designer:** proposals built from real catalog assets, applied only with approval.
- **Tools:**
  - a real XLSX and CSV produced from a messy spreadsheet;
  - per-role tool permissions enforced.
- **Simulation routine:** staggered shared slots.
- **PM orchestration (fake provider, test-only):**
  - subtasks with dependencies, communications and a plan document;
  - depth limit enforced.

**Unit (`unit.test.ts`):**

- **Tokens:** access token round trip, tamper detection, and refresh hashing.
- **Office geometry:** footprint rotation, out-of-floor detection, activity mapping.
- **Provider:** reports `not_configured` instead of pretending; connection failures become retryable.
- **OpenAPI:** every registered route is documented (82 routes scanned).
- **ZIP:** zip-bomb cap.

> The PM orchestration tests use a **fake provider object inside the test only**. This tests orchestration logic (plans, dependencies, delegation limits), not model quality. No fake endpoint exists outside tests.

## Web tests (20)

**`office-systems.test.ts` (10):**

- placement footprints and validation;
- surface height;
- wall snapping;
- wall derivation and door spans;
- build history undo/redo.

**`navigation-clips.test.ts` (10):**

- **Navigation:**
  - routes through doors without touching blocked cells (densely sampled);
  - no path through a wall without a door;
  - a door stays open when a neighbour's longer, door-less edge overlaps it;
  - `validateReachability` reports cut-off rooms;
  - detours around furniture;
  - avoids other characters' cells (dynamic obstacles).
- **Animation:**
  - all 21 required clips exist with well-formed keyframes;
  - clips are built and cached on existing bones only;
  - the retargeting identity `parentWorld · local = Δ · parentWorld · rest` holds for a non-trivial rest pose;
  - unknown clip ids fall back to idle.

These tests found real defects, all fixed:

- Paths always ended with a small detour through the goal cell's centre (`findPath`).
- **Doors were closed by overlapping walls.** When two rooms share a wall line with different extents, the neighbour's door-less edge was drawn and blocked over the door (`deriveWalls`).

## HQ layout validation

Running `validateReachability` on the live Nexxus HQ (the same check as the Build Mode warning) found **rooms that characters could not reach**:

| Floor | Unreachable | Cause | Fix |
|---|---|---|---|
| L1 | Restrooms | The wall bug above, plus a floor lamp placed in front of the door | Wall fix; lamp moved behind the sofa |
| L3 | Coffee Bar | Kitchen counter directly behind the only door | Door moved to `at −2.0` (x ≈ 2) |
| L3 | Relaxation Lounge, Executive Terrace | Display shelves directly behind the lounge door; the terrace is reached through the lounge | Shelves moved to x −0.3 |

- The fixes were applied through the regular API, so each change is a layout version that can be rolled back.
- `create-hq.ts` and `add-terrace.ts` were corrected too.
- After the fixes, all rooms on L1, L2 and L3 are reachable (live layout version 5).

## Not tested, or not testable here

| Area | Status | Reason |
|---|---|---|
| Live multi-agent project (PM plan → subtasks → review) | **Not run yet** | 9router is connected and a single task was verified live (see below). A full project run uses several model calls and was left for the owner to start. |
| Real-GPU frame rate | Not measurable | Headless Chromium uses SwiftShader (CPU). See `PERFORMANCE_REPORT.md`. |
| Socket.IO multi-client sync end-to-end | Manual only | Events and rooms are covered indirectly; there is no automated two-browser test. |
| Backup and restore drill against real PostgreSQL | **Not run** | No `pg_dump` 18 in this environment, and installing one was not permitted. The script logic *was* verified with stub pg tools (checksums, retention, confirmation guard, tamper detection, uploads moved aside). |
| Nginx config (`nginx -t`), compose `config` | Not run locally | No nginx or Docker here. Both run in CI (`deploy-configs` job). |
| CI workflow itself | Not run | No push to GitHub was made (not requested). |
| Browser E2E (Playwright assertions) | Not implemented | The capture script verifies pages render without page errors, but it is not an assertion suite. |

## Live AI verification (9router, 2026-11-27)

| Check | Result |
|---|---|
| Provider health and model discovery | OK: 36 models (Codex subscription `cx/*`, free `oc/*`) |
| Capability probe (`POST /ai/providers/primary/test`) | chat OK (1.7 s, `gpt-6.2-sol`); streaming, JSON mode, tool calling and usage reporting all OK |
| Direct smoke test | `cx/gpt-6.2-sol` 2.8 s, `cx/gpt-6-luna` 1.6 s, `oc/deepseek-v4.1-flash-free` 1.8 s (valid JSON each) |
| Real task through the worker | "Outline research questions for Q4 market study" (Researcher): queued → COMPLETED in about 20 s. Deliverable `research-report.md` (2,214 bytes) stored as a FileObject and readable via preview. The content states that no web access or source files were available. |

## Visual verification

`node tools/screenshots/capture.mjs` (headless Chromium, SwiftShader) captured the office floors, night mode, Build Mode, room close-ups, employee close-ups and every management page at **1920×1080** and **1366×768**. Output is in `docs/screenshots/final/`. Each run reports page errors; see `PHASE_STATUS.md` for the result of the final run.
