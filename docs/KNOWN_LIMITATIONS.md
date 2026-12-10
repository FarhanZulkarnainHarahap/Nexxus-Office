# Known Limitations

_Last updated: 2026-11-27. Each item is a verified limitation of the current code or environment, not a guess._

## Blocked on the owner

| Item | What is needed |
|---|---|
| **Live multi-agent project run** | 9router is connected and verified. Start a project from the PM (AI Command → "Plan the next steps", or Projects → plan) to exercise the full plan → subtasks → review cycle. This uses several model calls against your subscription. |
| **Nine distinct production characters** | Create them in VRoid Studio (GUI, not installed here). Exact steps are in `CHARACTER_ASSET_REPORT.md`. Today all nine employees share one licensed base model, differing only in colour and height. |
| **Production deployment** | A domain, VPS access and approval. Templates are ready in `deploy/` (`DEPLOYMENT.md`). |

## Characters and animation

- The nine employees are palette variants of one model, **not production characters**.
- Hair and skirt spring bones are not simulated on cloned characters. This only affects the base VRM fallback: the employees' own Meshy GLBs have no such bones.
- No foot IK. Large turns while standing are stepped round (`turn_step`), and the walk stride follows the ground speed. Small turns can still slide the feet slightly, and stair clips are not linked to step geometry.
- Doorways use automatic sliding doors (they open for any character within reach); the manual `door_open` push gesture is not used.
- Floor changes are walked both ways: departing characters walk to the elevator (or out of the L1 entrance when going home) before they are removed, and arrivals from home enter through the L1 entrance. The departure is only animated while someone is viewing that floor. Elevator landing doors open and close for arrivals and departures (with a lit cab behind them), but there is no moving cab or floor indicator.
- Facial animation is limited to blinking and the talking mouth.
- Paths are computed when the target changes. When someone is right ahead, both step aside. Between two walkers one slows down; a walker always stops 0.5 m short of someone standing still. After 1.2 s it re-plans around that person, or squeezes past beside them in narrow corridors. If neither works, it walks on after 2.5 s. Characters may still brush shoulders (about 0.4 m apart) in 1.5 m corridors, though never through walls or furniture.

## AI employees

- No code execution or test sandbox. Programmer output is packaged source with an explicit "not executed" note, and QA reports state that automated tests could not run.
- No web browsing. The researcher works only from attached files and says so.
- Model quality, JSON compliance and tool-calling support depend on the configured 9router model. `POST /ai/providers/:id/test` reports live capabilities once credentials exist.
- One correction round per project review (by design, to bound cost).

## Build Mode

- Walls are derived from room boundaries. There is no free-standing wall drawing tool.
- Windows exist as an exterior wall style (window, solid or railing); there is no per-window placement.
- Room and object edits are **last-write-wins** between concurrent editors. Full layout saves (`PUT /layout`) and Interior Designer approvals are version-checked. Every edit writes a layout snapshot, so any version can be restored.
- Navigation and exit validation (rooms reachable from the elevator core) is a client-side warning on room edits. The server validates bounds, overlap and doors, but not path reachability.

## Interior Designer

- Proposals are rule-based (rows, clusters and perimeter strategies, plus decor), validated against collisions, doors and reachability. The AI only adds a written explanation, and only when a provider is configured.
- Only furniture already in the catalog is used.

## Platform and operations

- File storage is local disk only (no S3 driver). Back up the uploads volume.
- XLSX, DOCX and PDF parsing loads whole documents in the worker. This is bounded by the 25 MB upload cap and the worker memory limit (see `SECURITY_AUDIT.md`).
- Password reset by email works only when SMTP is configured on the API (`SMTP_HOST`, `MAIL_FROM`, …); without it no reset email is sent, and an administrator can recover an account on the server with `node dist/cli/set-login.js`. No MFA, email verification (a changed sign-in email is not confirmed by a link, only the old address is notified) or uploaded-file malware scanning.
- No browser E2E assertion suite, and no automated multi-client real-time test.
- Node 20 reached end of life in April 2026. The Dockerfiles and local environment still use 20; CI also tests the API on Node 22. Upgrade the images to 22 LTS after CI passes.
- The backup and restore scripts have not been exercised against PostgreSQL 18 (no `pg_dump` 18 here).

## Rendering

- **Black frame at certain canvas sizes, Medium/High preset only, seen in SwiftShader.** In headless Chromium (CPU renderer), a canvas of exactly about 1034–1036 × 674 px renders the scene black: geometry and labels are present, lighting output is zero. It happens through a plain window resize as well as by opening or closing panels. 694 and 952 px wide are fine. The Low preset (no bloom) is fine at every size.
  - Diagnosis so far: the render loop and WebGL context stay alive (764 draw calls per frame). Recompiling materials or disabling shadows does not recover it, but switching to Low does. That points at the Bloom (mipmap blur) pass at specific sizes.
  - **Not yet checked on a real GPU.** To check: on your machine, open and close dashboard panels and drag the window width on High; report any black frame. Workaround if it happens: use the Medium/Low preset, or resize the window slightly.

## Measurement

- FPS cannot be measured in this environment. Headless Chromium uses SwiftShader (CPU), so frame times are 1–4 s per frame regardless of optimisation. Draw calls and triangle counts are measured exactly; real-GPU FPS needs a run on real hardware (`PERFORMANCE_REPORT.md`).
- Draw calls on the densest HQ floor (L1) are 582 (Low) and about 845 (Medium and above), above the aspirational target of under 500. Each character adds about 10 calls on Low and about 40 on High (`PERFORMANCE_REPORT.md`).

## Group chat, commands, schedule (phases 95–117)

- **Commuting is not implemented.** Employees are not simulated walking through the city to the HQ. Recalled or arriving employees appear at the L1 entrance (ground floor) or their floor's elevator and walk to the target; they are not teleported to the desk. The COMMUTING attendance state does not exist.
- **Arrival confirmation needs a viewer.** Command runs complete only when a browser rendering that floor reports the character's arrival. Destinations on floors nobody is viewing stay NAVIGATING until viewed. The server never assumes arrival.
- **Schedules are company-wide.** There are no employee-specific or flexible schedules, effective dates or configurable lunch/extra breaks; breaks are placed inside the shift automatically. The schedule lives in `Company.settings` (history comes from the audit log), not in separate schedule tables.
- **Attendance is partial.** There is no leave management (ON_LEAVE), and break start/end are not recorded as attendance events. Attendance state is derived from presence and the CEO override, not stored as an enum.
- **Group chat:**
  - attachments are disabled;
  - unread state is per browser (localStorage);
  - mentions are JSON on the message (no MessageMention table);
  - live @mention AI replies go through the real provider worker but were not exercised in this session's browser run.
- `POST /commands` has no idempotency key. Commands are recorded in `CommandExecution`, not in `AuditLog`.
