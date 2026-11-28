# Character Interaction System

_Master prompt §10–26. Status: see `PHASE_STATUS.md`._

## What the CEO can do

| Action | How | Code |
|---|---|---|
| Hover | Pointer over a character: ring plus "name · role" label, grab cursor | `three/characters/Character.tsx` |
| Select | Click (press and release without moving) | same |
| Focus | Double-click: the camera centres on the character | same → `useUI.camera("focus")` |
| Pick up / drag | Hold 220 ms, or move more than 6 px while pressed. The character lifts 0.38 m and follows the pointer with a spring (stiffness 70, damping 11), playing `drag_struggle` faster when moved faster | `Character.tsx`, `interaction.ts` (`DRAG`) |
| Release | Lands on the **nearest walkable nav-grid cell** (never inside walls or furniture, never off the floor), then plays `landing` and `recover`. The position becomes a "Moved by CEO" direction | `Character.tsx → endDrag` |
| Context menu | Right-click: Talk, View profile, Assign task, Move here…, Go to workstation / meeting room / coffee bar / break / prayer room, Return to schedule, Focus camera | `components/office/character-menu.tsx` |
| Click-to-move | "Move here…", then click the floor: the click is validated (walkable cell within 0.45 m plus a path from the character). Green marker if valid, red if not. Esc cancels | `CharacterLayer.tsx` |

## Design rules

- **Visual only.** Directions (`useCharacters.overrides`) change where a character stands. They never pause, cancel or fake real AI execution, which runs in the BullMQ worker. A working employee that is moved shows a **"working in background"** badge.
- **No shared seats.** "Go to" picks real layout spots (`three/characters/spots.ts`) and skips any seat or interaction point used by another employee (server positions plus CEO directions). This is covered by unit tests.
- **Camera safety.** Camera controls pause as soon as a character is pressed and resume on release, cancel or lost pointer capture.
- **No LLM calls for reactions.** Reaction lines are predefined per role, in Indonesian and English (chosen from the browser language), with a 3.5 s cooldown.
- **Cheap raycasts.** Each character has an invisible box collider. Pointer events hit it instead of the skinned mesh.

## Known gaps

- Directions are **per browser session**. They are not persisted or synced between clients yet (planned: `CharacterPosition` model, `PATCH /characters/:id/position`, socket broadcast).
- Not built yet:
  - WASD manual control (§19);
  - Follow Me and gather (§22);
  - interaction settings (§26);
  - a character outline shader;
  - cross-floor click-to-move.
- Facial reactions are not possible with the current assets (no morph targets; blocker B7).

## Verification

- Unit tests: `web/src/__tests__/navigation-clips.test.ts`, covering spots, occupancy and nearest-cell-to-world conversion.
- Browser test: `node tools/screenshots/drag-test.mjs <outDir>`. Evidence is in `docs/screenshots/interaction/` (before, while dragging, after release).
- While writing that test, a real bug was found and fixed: `nearestFree()` returns grid cells, not metres, so drops landed off the floor. It is now documented and has a regression test.
