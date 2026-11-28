# Production Readiness Report — phases 95–117 (2026-11-28)

The overall platform score remains as in `PRODUCTION_READINESS_AUDIT.md` (about 43/100). This report covers the group chat, command, attendance and schedule work only.

## Reported bugs → root cause → fix → evidence
| Bug | Root cause | Fix | Evidence |
|---|---|---|---|
| Employees don't come when instructed | AI Command only sent a chat message; no command pipeline existed | Deterministic parser → `CommandExecution` → CEO destination pin; completion on real arrival | API scenario B; browser: 9/9 OFFLINE → NAVIGATING → COMPLETED after 9 arrival reports |
| Changing working hours does nothing | Simulation used a hard-coded routine table; saved hours were never read | `buildRoutine(scheduleFromSettings(settings))` | API scenario A |
| Employees stay offline after changing hours | No re-evaluation until the next tick, and shared break slots had no parallel desk slot, so the fallback was "off duty" | Immediate tick in `PATCH /company` + socket broadcast; desk slot alongside shared breaks | API scenario A + regression test |
| Schedule / Resume ignored when the lifestyle simulation is off | The tick skipped companies with `simulation.enabled=false` entirely | Attendance-only (desk) routine when the lifestyle simulation is off | API regression test |
| No group chat | Not implemented | Group Chat module with 7 default groups, commands and automated acknowledgements | API tests; browser screenshots |

## Tests
- API: 72/72 (phase95.test.ts 23/23).
- Web: 37 passed.
- Typecheck and lint are clean. The production build compiled.

## Remaining
See KNOWN_LIMITATIONS.md, "Group chat, commands, schedule". The main item is commuting, which is blocked by the Living World.

Not deployed. No production or VPS changes.
