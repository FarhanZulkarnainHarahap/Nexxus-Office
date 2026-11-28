# Character State Machine (phases 102, 106, 112)

**Inputs, in priority order:**
1. Real AI work: `currentTaskId` / WORKING / WAITING_*.
2. Client RTS overrides (`useCharacters`).
3. CEO command pins (`position.commandId`).
4. The schedule routine.

The schedule never overrides 1–3.

```
away ──(schedule start | recall)──▶ elevator arrival ──walk──▶ target ──onArrive──▶ COMPLETED/ARRIVED
target ──(routine slot change)──▶ walk ──▶ coffee | lunch | pray | meeting | billiards | rest | desk
any ──(end_shift | off duty)──▶ away (check-out)        ARRIVED ──(resume)──▶ routine
```

- Away employees are not rendered. On returning they arrive via the elevator of their floor; there is no teleport to the desk.
- Arrival (distance < 0.15, or already at the destination) triggers `onArrive`. For command targets this posts `/commands/:id/arrived` once.
