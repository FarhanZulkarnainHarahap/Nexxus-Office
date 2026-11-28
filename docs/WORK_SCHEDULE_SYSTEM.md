# Work Schedule System (phases 103–104, 113)

**UI:** sidebar → **Work Schedule** (`web/src/app/schedule/page.tsx`); timezone and hours are also on the Company page.
**Storage:** `Company.settings` holds `timezone`, `workdayStart`, `workdayEnd`, `workingDays` (0 = Sunday) and `holidays` (YYYY-MM-DD).
**Engine:** `api/src/simulation/schedule.ts` → `buildRoutine(schedule)`.

## Routine generated from the saved schedule
Nothing is hard-coded in character components.
- An arrival slot 20 minutes before the start.
- A morning coffee, the meeting, prayer and lunch around noon (or mid-shift).
- An afternoon coffee, then billiards and rest.
- "Wrapping up" in the last 30 minutes.
- Desk time in between.

Shared breaks always run alongside desk slots, so the rest of the team stays at work during them. This was the root cause of employees staying offline, and it now has a regression test.

Overnight shifts (end ≤ start) are split across midnight. Non-working days and holidays are off duty all day.

## Immediate synchronisation (the root fix for "changing hours does nothing")
`PATCH /company` with any schedule key:
1. Runs `simulationTick(now, companyId)` **in the request**.
2. Broadcasts `company:schedule-updated`.
3. Every open client refetches the company, world clock, employees, attendance and history.

No refresh, restart or 30-second wait is needed. Scenario A covers this: 13–17 at 10:00 puts everyone OFFLINE, and saving 08–17 puts everyone present immediately.

## Lifestyle simulation off
`settings.simulation.enabled = false` turns off the lifestyle activities (coffee, lunch, meetings, billiards). **Attendance still follows the schedule:** employees are at their desk during the shift and off duty outside it, and Resume and End working day keep working.

Before this fix, the tick skipped the whole company, so saved hours and Resume did nothing. This was found in the browser run because the dev company had the simulation switched off. It is covered by a regression test.

## History
`GET /company/schedule-history` lists the schedule keys from the existing `company.update` audit log entries.

## Not done
- Employee-specific schedules, flexible hours, effective dates and configurable lunch or extra breaks.
- Breaks are placed automatically inside the shift.
