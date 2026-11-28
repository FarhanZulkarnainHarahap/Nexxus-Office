# Employee Recall System (phase 108)

Buttons are on Group Chat (scoped to the group) and Work Schedule (whole company). Component: `components/commands/quick-actions.tsx` → `POST /commands {action, employeeIds?, source:"quick-action"}`.

| button | action | effect |
|---|---|---|
| Call everyone to office | recall_office | `settings.attendance = {mode:"recall"}`; everyone walks to their desk; off-duty hours become **overtime** |
| Return to workstations | return_workstations | desks; COMPLETED per arrival |
| Start company meeting | meeting | reserves meeting seats (overflowing into other meeting rooms); BLOCKED with a reason when full or missing |
| Everyone take a break | break | lounge sofas and armchairs |
| End working day | end_shift | `attendance = {mode:"end"}`; releases pins; everyone goes off duty immediately (check-out) |
| Resume autonomous schedule | resume | clears the override and pins; the schedule decides immediately |

The world clock shows the shift as **Overtime (recalled)** or **Day ended by CEO** while an override is active.
