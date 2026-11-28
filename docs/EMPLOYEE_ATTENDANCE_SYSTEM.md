# Employee Attendance System (phases 106–107)

Model `AttendanceRecord` (additive migration `20261128122352_attendance_records`): `date` (company-local), `checkInAt`, `checkOutAt`, `source` (schedule | ceo-recall), `late`, `overtime`, `earlyLeave`.

Records are written only on **real presence transitions** (`api/src/simulation/attendance.ts`):

- **Schedule tick, away → present:** check-in.
  - `late` if more than 15 minutes after the start, within the shift.
  - `overtime` if outside the shift or under a CEO recall.
- **Schedule tick, present → away:** check-out.
  - `earlyLeave` if the shift is still running and it was not the CEO ending the day.
- **CEO recall:** the check-in happens on the character's **actual arrival** (`POST /commands/:id/arrived`), not when the command is sent.

`GET /company/attendance?date=` feeds the "Attendance log" card. "Attendance now" shows each employee as present or away, plus a **CEO command** badge and an **AI task** badge. These are separate dimensions.

## State categories (phase 106)

| category | source |
|---|---|
| attendance | present / away from `EmployeeState.activity`; overtime / ended from `settings.attendance` |
| AI execution | `Task.status` / `currentTaskId` |
| visual | `activity` + `position` |
| provider | AI provider health |

Real AI work is never interrupted by attendance changes: the tick skips employees with `currentTaskId`.

## Not done
- No stored attendance enum (OFF_DUTY / COMMUTING / ON_LEAVE…); attendance is derived instead.
- No leave management.
- COMMUTING does not exist because there is no city or travel.
