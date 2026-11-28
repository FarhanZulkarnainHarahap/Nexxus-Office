# RTS Character Control

_Master prompt v3 §16–27. Code: `web/src/components/office/character-controls.tsx`, `web/src/three/characters/{CharacterLayer,Character,commands}.tsx`, `web/src/stores/characters.ts`._

## Controls

| Input | Action |
|---|---|
| Left-click character | Select it and show the interaction bubble (portrait, name, role, real status, activity, Private Chat / Move / Assign Task / More) |
| Ctrl/⌘ + click character | Toggle multi-selection |
| **Ctrl/⌘ + drag on the floor** | Box selection (see the decision below) |
| Left-click empty floor | Clear selection; while Move is active, set the destination |
| M, or Move in the bubble or group bar | Move targeting (crosshair cursor, status bar) |
| Right-click floor (with a selection) | Direct move |
| Shift + destination | Append a waypoint; the queue is visited in order |
| S | Stop at the current position (queue cleared) |
| H | Hold position (toggle); autonomous re-targeting suspended |
| Esc | Cancel move targeting, then the menu, then the selection |
| Double-click character | Focus the camera |
| Press and hold / drag character | Pick-up and drag (Honkai-style), unchanged |
| Right-click character | Context menu (More) |

Hotkeys are ignored while typing (inputs, textareas, Monaco, Xterm, `role=textbox`) and in Build Mode.

**Decision:** plain left-drag still **rotates the camera**, because the requirements also say to preserve the existing camera controls. Box selection therefore uses **Ctrl + drag**, consistent with Ctrl + click.

## Behaviour

- **Formation.** Each selected character gets its own walkable slot near the destination (`formationSlots`): at least 0.7 m apart and reachable from the centre, so slots never land behind a wall. The nearest character takes the nearest slot.
- **Path preview.** A dashed line from the character through the destination and its queued waypoints, with rings at each stop. Valid and invalid destinations flash green and red markers.
- **Arrival.** Reaching a CEO destination advances the waypoint queue. After the last stop the character stays put; it does not walk back.
- **Visual priority** (high to low): safety/landing → drag → CEO move or waypoints → furniture direction → hold → real-task / schedule behaviour → idle.
- **Real work is never touched.** Move, Stop and Hold never pause or cancel AI execution. A moved working employee shows a "working in background" badge.

## Verified

- Unit tests: formation slots are distinct, spaced, walkable and never across a door-less wall.
- Browser test `tools/screenshots/rts-test.mjs`, run at 1920×1080 against the live office:
  - click select with the bubble;
  - Move via the bubble, then a destination;
  - Shift waypoint queued;
  - Ctrl+drag box selection;
  - right-click group move;
  - H hold;
  - no page errors.

  Screenshots are in `docs/screenshots/rts/`.
- The test found a bug, now fixed: the floor plane's click handler cleared the selection the character had just set.

## Not done yet

- Persistence and server validation of commands, with multi-client sync (§32–33).
- Cross-floor destinations (stairs or elevator routing).
- Furniture-targeted move: clicking a chair to walk there and sit. "Go to …" in the menu covers the common cases.
- Line and follow formations; configurable key bindings; an outline shader.
