# Furniture Interaction System (anchors + IK)

_Prompt "Critical character animation, furniture alignment & interaction fix". Code: `web/src/three/characters/{anchors,ik,Character,CharacterLayer}.ts(x)`._

## Root causes found (and fixed)

| Defect | Root cause | Fix |
|---|---|---|
| Seated too far from the desk | Characters sat on the chair object, which the HQ layout places **0.72 m** from the desk centre (desk edge at 0.40 m; keyboard about 0.6 m from the hips) | The seat comes from the **desk's anchor**: hips 0.20 m from the front edge, knees under the desk, still on the chair's seat area |
| Hands not reaching the keyboard | Typing poses were fixed bone angles tuned for the old VRM proportions; there was **no IK** | **Analytic two-bone arm IK** after the mixer. Targets are the keyboard and mouse anchors; bone lengths come from each rig, so every character adapts automatically |
| Motionless at the workstation | `clipFor()` mapped simulated "At workstation" to `sit_idle` (the mixer itself was fine) | **Work routine** per character: seeded, desynchronised, weighted typing 15–40 s / mouse 5–12 s / monitor reading 6–15 s / thinking 4–8 s. Still labelled **SIM** when no real task runs |
| Too far from the coffee machine, reaching into air, no cup | The interaction point was 0.75 m from the *machine* centre, ignoring the counter edge and stools; the drinking clip had no target and there was no prop | **Counter anchors**: stand 0.30 m from the counter's front edge, slid along the counter to the nearest free nav cell (stools avoided). **Coffee routine**: press (hand IK on the button) → wait → take the cup (hand at the cup-rest point) → drink cycle (cup to mouth, then chest). The **cup prop** follows the hand and stays upright |

## Anchors (floor-local, from the real furniture transform)

- **Workstation** (`deskAnchors`): `seat`, `facing`, `leftHand`/`rightHand` (keyboard, taken from the computer set on that desk), `mouse`, `look` (monitor).
- **Counter appliance** (`counterApplianceAnchors`): `stand`, `facing`, `button`, `cupRest`, `look`.

Anchors are computed from position, rotation and scale every time, so moving, rotating or duplicating furniture in Build Mode keeps them correct. There are no global coordinates.

## IK (`ik.ts`)

- The desired elbow is placed in the plane of shoulder→target and a pole vector (down, outward per side, slightly back).
- The upper arm, then the forearm, are aligned using world rotations converted to local space.
- Targets are clamped to 99 % of arm length (no stretching).
- Weights blend in and out smoothly.

Unit tests cover:
- a reachable target hit within 1 cm;
- no stretching;
- weight 0 leaving the pose unchanged.

## Interaction lifecycle

RESERVE (server reservation) → NAVIGATE (A*) → ALIGN (anchor position and facing) → ENTER (sit_down / stop) → INTERACT (routine + IK; coffee stages advance only after the hand has reached its target) → EXIT (stand_up / walk) → RELEASE (the next server reservation). Leaving mid-routine resets it, puts the cup away and blends the IK out.

## Visual verification

`docs/screenshots/furniture-interaction/` has the desk (hands on the keyboard), L1 coffee (cup in hand at the machine) and L3 coffee bar (standing between stools, reaching the machine). Taken with `tools/screenshots/closeup-character.mjs` at simulated 10:00.

## Not done yet (honest)

- **Finger animation:** the Meshy rigs have **no finger bones**, so typing shows hand and wrist motion, not fingers.
- **Foot IK:** none, so feet may slightly float or slide on turns.
- **Prop grip** is a world-space follow of the hand, not a calibrated per-bone grip.
- The cup is a simple procedural mesh; there are no plates, books or cue props yet.
- **Other furniture** (sofas, meeting chairs, billiards, prayer mat, doors) still uses seat or interaction points without IK routines.
- **Debug anchor overlay and calibration editor** (§16–17): not built.
- **Per-character calibration overrides:** not needed so far, because IK adapts to the rig, but there is no editor to save overrides.
