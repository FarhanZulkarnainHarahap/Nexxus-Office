# World Clock (phase 105)

`GET /world/clock` is authoritative and served by the server. It returns:
- `timezone` (default Asia/Jakarta);
- `simulatedMinute`;
- `clockMode`: "real-time", or "manual (SIMULATION_CLOCK)", which is dev/test only and ignored in production;
- `schedule`, `attendance`;
- `shift` (working-hours | off-duty | overtime | ended-by-ceo).

The simulation tick, the schedule page, Group Chat and attendance all use the same company-local minute, weekday and date (`localMinutes` / `localWeekday` / `localDate` in `simulation/routine.ts`). The web client refetches every 30 s and on `company:schedule-updated`.

Not done: accelerated or paused simulation time for the whole world (Living World).
