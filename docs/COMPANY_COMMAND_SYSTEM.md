# Company Command System (phases 99–102, 108, 110)

Code: `api/src/modules/commands/{parser,executor,commands.routes}.ts`; web `services/commands.ts`, `components/commands/*`, arrival reporting in `three/characters/CharacterLayer.tsx`.

## Parsing (deterministic, no LLM)
`parseCommand(text, employees, rooms)` recognises Indonesian and English phrases:

| action | examples |
|---|---|
| recall_office | "Semua karyawan datang ke kantor sekarang", "@everyone masuk kantor", "Everyone report to the office" |
| return_workstations | "Semua kembali ke meja kerja masing-masing", "All employees return to their workstations" |
| meeting | "Start the company meeting", "Programmer dan UI/UX Designer masuk ruang meeting" |
| break | "Semua karyawan istirahat" |
| resume | "Semua kembali bekerja", "Resume work" |
| move_to | "Natalie datang ke ruangan CEO" (the executive room) |
| end_shift | end the working day |

Targets can be everyone, names (first or full) or role aliases. Ordinary conversation returns `null` and falls back to chat. The parser cases are covered by tests.

Entry points:
- Group Chat messages.
- The dashboard **AI Command** panel, which tries `POST /commands` first and falls back to chat/task when `{recognized:false}`.
- Recall quick actions, which send a structured `{action}`.

## Execution
`executeCommand` creates a `CommandExecution` and one `EmployeeCommandExecution` per employee.

- **recall_office / return_workstations:** the target is the employee's assigned workstation. Without one the employee is BLOCKED with the reason "No assigned workstation".
- **meeting:** seats are reserved in the meeting room that fits everyone. If none fits, it overflows into the other meeting rooms. Employees left over are BLOCKED with "No free seat left…". If there is no meeting room at all, everyone is BLOCKED.
- **break:** lounge sofas and armchairs. **move_to:** seats in the named room.
- The destination is written to `EmployeeState.position` with `commandId` and `simulated:false`.
- **Priority (phase 102):** `simulationTick` skips employees with an ACCEPTED/NAVIGATING/ARRIVED run, so the autonomous routine cannot override a CEO command.
- **Real AI work is preserved:** WORKING / WAITING_* status and `currentTaskId` are kept, so only the visual location changes.

## Completion = actual arrival
A run stays **NAVIGATING** until a browser that renders the office reports that the character physically reached the target:
- `Character.onArrive` → `POST /commands/:id/arrived`.
- This is idempotent, and ignored if a newer command has superseded it.
- recall and return_workstations become **COMPLETED** on arrival, and the employee returns to the routine.
- meeting, break and move_to become **ARRIVED** and hold there until **resume**.

Command status: COMPLETED (all arrived or completed), IN_PROGRESS, PARTIAL (some blocked), FAILED (none succeeded), or CANCELLED. Every change broadcasts `command:updated`.

`POST /commands/:id/cancel` releases the pins and runs the schedule immediately. `POST /commands/:id/retry` re-executes only the BLOCKED, FAILED and CANCELLED employees.

## Verified
- API tests: `tests/phase95.test.ts`.
- Browser run of `tools/screenshots/command-test.mjs`:
  - **Recall** of 9 OFFLINE employees went to NAVIGATING, the characters walked in from the elevator, and the command was COMPLETED only after 9 arrival reports.
  - **Meeting:** before the overflow fix, 6 ARRIVED and 3 BLOCKED (6 chairs). After it, 9/9 ARRIVED across meeting rooms, and the command was COMPLETED.

## Limits
- Arrival is confirmed only for floors that some open browser is rendering. Employees whose destination is on an unviewed floor stay NAVIGATING until that floor is viewed. There is no server-side navigation, and the server never assumes arrival.
- There is no commuting from the city (the Living World is not implemented). Recalled employees appear at the elevator and walk to their desk; there is no teleport to the desk.
- `POST /commands` has no idempotency key yet. Commands are recorded in `CommandExecution`, not in `AuditLog`.
