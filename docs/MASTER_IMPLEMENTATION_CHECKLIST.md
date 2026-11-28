# Master implementation checklist — 94 phases

Source: `docs/NEXXUS_MASTER_PROMPT.md`; SHA-256: `0ad781b9bdb640b6edb5ffcf67cfe7a84c118dac20f7a67c3c6448ab1524d270`.

2026-11-28 baseline. Every nonblank specification line is retained below. Unchecked means acceptance remains open, including existing partial implementations. Historical reports are evidence leads, not current proof. No whole phase is certified complete.

Dependencies below are implementation prerequisites; Stage A → B → C → D → E → F → G is the default, with independent work allowed when blocked. Tests: frontend baseline 31/31, API 45/45 (localhost permission required). Visual acceptance: pending fresh capture.

## Phase 1 — PRIMARY OBJECTIVE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Transform the existing Nexxus Virtual AI Office into a production-ready autonomous AI workplace inside a living, interactive 3D city.
- [ ] Combine the following interaction references:
- [ ] - The Sims 4: life simulation and furniture interaction.
- [ ] - Cities: Skylines: living city environment and traffic.
- [ ] - Warcraft III: character selection and movement commands.
- [ ] - Honkai Impact 3rd: interactive character pickup and dragging.
- [ ] - Modern premium SaaS dashboards: professional application interface.
- [ ] Use these products only as design and interaction references.
- [ ] Do not copy proprietary assets, branding, animations, maps, or source code.
- [ ] Nexxus must retain its original visual identity.
- [ ] The final product must combine:
- [ ] - Real autonomous AI employees.
- [ ] - Actual software development.
- [ ] - Actual browser automation.
- [ ] - Multi-agent collaboration.
- [ ] - Interactive 3D characters.
- [ ] - Professional character animations.
- [ ] - Interactive furniture.
- [ ] - Living city environment.
- [ ] - Traffic simulation.
- [ ] - Public transportation.
- [ ] - Residential areas.
- [ ] - Commercial buildings.
- [ ] - Employee lifestyle simulation.
- [ ] - Private employee communication.
- [ ] - Enterprise licensing.
- [ ] - Production security.
- [ ] Do not build a static visual demonstration.

## Phase 2 — PREVIOUS REQUIREMENTS AND PROMPT REFERENCES

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Continue all previous Nexxus master development requirements.
- [ ] The following ChatGPT writing block IDs identify previous development specifications:
- [ ] - 82741: Separate Next.js and Express.js architecture.
- [ ] - 83521: Office environment and 3D asset development.
- [ ] - 94721: Full application development continuation.
- [ ] - 83572: Remaining implementation phases.
- [ ] - 91742: Complete production implementation.
- [ ] - 83291: Character portrait and avatar system.
- [ ] - 85271: Character integration and To-Do List.
- [ ] - 93481: Skyvern browser automation.
- [ ] - 95381: OpenHands and combined autonomous AI workplace.
- [ ] - 96382: Interactive character pickup and dragging.
- [ ] - 84621: Independent character behavior, live monitors, and RTS controls.
- [ ] - 73591: Furniture alignment and interaction fixes.
- [ ] - 73821: Rigify finger rigging.
- [ ] - 62841: Complete character rigging, furniture interaction, and animation polish.
- [ ] These IDs are reference labels, not repository paths or accessible APIs.
- [ ] Read the corresponding saved prompt documents if they exist in the repository.
- [ ] If a referenced prompt is unavailable, continue using the consolidated requirements in this document and existing implementation reports.
- [ ] Do not invent missing requirements or claim to have retrieved unavailable documents.

## Phase 3 — PRESERVE EXISTING ARCHITECTURE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Maintain separate frontend and backend applications.
- [ ] Frontend:
- [ ] - Next.js App Router.
- [ ] - TypeScript.
- [ ] - React.
- [ ] - Tailwind CSS.
- [ ] - Shadcn/UI.
- [ ] - Zustand.
- [ ] - TanStack Query.
- [ ] - Three.js.
- [ ] - React Three Fiber.
- [ ] - Drei.
- [ ] - Existing animation libraries.
- [ ] Backend:
- [ ] - Express.js.
- [ ] - TypeScript.
- [ ] - PostgreSQL.
- [ ] - Prisma.
- [ ] - Redis.
- [ ] - BullMQ.
- [ ] - Socket.IO.
- [ ] - REST API.
- [ ] - Background workers.
- [ ] Additional services:
- [ ] - OpenHands Software Agent SDK.
- [ ] - Skyvern.
- [ ] - Existing authorized 9router integration.
- [ ] - Blender MCP.
- [ ] - Blender and Rigify.
- [ ] Preserve existing databases, users, employee identities, layouts, assets, and working features.
- [ ] Do not rebuild the application from scratch.

## Phase 4 — REPOSITORY AND PRODUCTION AUDIT

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Inspect the entire existing repository.
- [ ] Read:
- [ ] - docs/PHASE_STATUS.md
- [ ] - docs/KNOWN_LIMITATIONS.md
- [ ] - docs/PRODUCTION_READINESS_REPORT.md
- [ ] - docs/FURNITURE_INTERACTION_SYSTEM.md
- [ ] - docs/CHARACTER_ASSET_REPORT.md
- [ ] - docs/PERFORMANCE_REPORT.md
- [ ] - Existing asset manifests.
- [ ] - Existing implementation checkpoints.
- [ ] Classify each feature:
- [ ] - Not implemented.
- [ ] - Partially implemented.
- [ ] - Implemented but unverified.
- [ ] - Implemented and tested.
- [ ] - Production ready.
- [ ] - Blocked.
- [ ] Define weighted readiness criteria before calculating percentages.
- [ ] Do not count planned features as implemented.
- [ ] Do not count mocked provider execution as verified live execution.
- [ ] Maintain a persistent implementation checklist.

## Phase 5 — PRESERVE COMPLETED FIXES

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve the previously reported improvements:
- [ ] - Furniture-local interaction anchors.
- [ ] - Two-bone arm IK.
- [ ] - Character-specific arm measurements.
- [ ] - Correct workstation positioning.
- [ ] - Keyboard and mouse targets.
- [ ] - Independent typing routines.
- [ ] - Monitor look-at targets.
- [ ] - Coffee machine interaction anchors.
- [ ] - Stool obstacle avoidance.
- [ ] - Coffee preparation sequence.
- [ ] - Coffee cup attachment.
- [ ] - Independent animation timing.
- [ ] - SIM status indicators.
- [ ] - Existing employee names.
- [ ] - Existing character appearances.
- [ ] - Existing passing tests.
- [ ] Do not regress working desk and coffee interactions.

## Phase 6 — TEN EXISTING CHARACTERS

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve the ten existing Meshy characters.
- [ ] Roles:
- [ ] - CEO.
- [ ] - Executive Assistant.
- [ ] - Project Manager.
- [ ] - Full Stack Programmer.
- [ ] - UI/UX Designer.
- [ ] - Data Entry Specialist.
- [ ] - Researcher.
- [ ] - QA Engineer.
- [ ] - Interior Designer.
- [ ] - Administrative Assistant.
- [ ] Use current database identities.
- [ ] Do not restore outdated employee names.
- [ ] Do not change gender, hairstyle, clothing, facial appearance, or accessories without approval.
- [ ] The CEO remains primarily user-controlled.

## Phase 7 — CHARACTER ASSET BACKUP

- Status: Partially implemented / acceptance pending.
- Dependencies: 4, 6.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Back up all original character assets.
- [ ] Preserve:
- [ ] - GLB files.
- [ ] - FBX files where available.
- [ ] - Blender source files.
- [ ] - Mesh geometry.
- [ ] - Armature.
- [ ] - Materials.
- [ ] - Textures.
- [ ] - Skin weights.
- [ ] - Animation clips.
- [ ] - Runtime asset mappings.
- [ ] Use versioned assets and rollback capability.
- [ ] Never overwrite the only working character model.

## Phase 8 — BLENDER MCP AND RIGIFY

- Status: Blocked: Blender MCP unavailable; pilot not verified.
- Dependencies: 7.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use Blender MCP and Blender Python API.
- [ ] Verify:
- [ ] - Blender version.
- [ ] - Blender MCP connectivity.
- [ ] - Rigify compatibility.
- [ ] - Existing character rigs.
- [ ] - Existing animation assets.
- [ ] Enable the compatible official Rigify add-on or extension.
- [ ] Use Rigify Human Meta-rig as an anatomical reference.
- [ ] Inspect all ten character models before modification.

## Phase 9 — FINGER RIGGING

- Status: Blocked: Blender MCP unavailable; pilot not verified.
- Dependencies: 8.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement articulated finger rigging.
- [ ] Support:
- [ ] - Thumb.
- [ ] - Index finger.
- [ ] - Middle finger.
- [ ] - Ring finger.
- [ ] - Little finger.
- [ ] Target three deform bones per finger where appropriate.
- [ ] Approximately 30 finger deform bones per character.
- [ ] Inspect finger topology and separation.
- [ ] Prefer integrating finger chains into the existing Meshy armature.
- [ ] Preserve existing body bones and skin weights.
- [ ] Use localized automatic weighting and manual or scripted weight painting.
- [ ] Do not blindly replace the entire armature.
- [ ] If full Rigify conversion is necessary, perform it on a duplicate model and retarget existing animations.
- [ ] Do not claim completion merely because finger bones exist.
- [ ] Actual mesh deformation is mandatory.

## Phase 10 — PILOT CHARACTER

- Status: Blocked: Blender MCP unavailable; pilot not verified.
- Dependencies: 9.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Complete the Full Stack Programmer as the initial rigging pilot.
- [ ] Verify:
- [ ] - Original appearance.
- [ ] - Walking.
- [ ] - Sitting.
- [ ] - Arm IK.
- [ ] - Finger articulation.
- [ ] - Keyboard typing.
- [ ] - Mouse interaction.
- [ ] - Coffee cup grip.
- [ ] - Character dragging.
- [ ] - RTS movement.
- [ ] - GLB compatibility.
- [ ] Only proceed to remaining compatible characters after the pilot passes.
- [ ] If hand topology is unsuitable, document the limitation and preserve the original asset.

## Phase 11 — HAND ANIMATION LIBRARY

- Status: Blocked: Blender MCP unavailable; pilot not verified.
- Dependencies: 10.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create reusable hand poses and animations:
- [ ] - Relaxed hand.
- [ ] - Open hand.
- [ ] - Closed hand.
- [ ] - Pointing.
- [ ] - Waving.
- [ ] - Keyboard typing slow.
- [ ] - Keyboard typing normal.
- [ ] - Keyboard typing fast.
- [ ] - Mouse grip.
- [ ] - Mouse click.
- [ ] - Mouse scrolling.
- [ ] - Coffee cup grip.
- [ ] - Glass grip.
- [ ] - Smartphone grip.
- [ ] - Smartphone typing.
- [ ] - Pen grip.
- [ ] - Writing.
- [ ] - Book grip.
- [ ] - Document grip.
- [ ] - Billiard cue grip.
- [ ] - Billiard bridge.
- [ ] - Door handle grip.
- [ ] - Spoon grip.
- [ ] - Fork grip.
- [ ] - Prayer hand poses.
- [ ] Use compatible additive animation layers.
- [ ] Preserve body animations and arm IK.

## Phase 12 — FOOT IK AND FULL BODY ALIGNMENT

- Status: Partially implemented / acceptance pending.
- Dependencies: 6, 14.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Left and right foot IK.
- [ ] - Ground detection.
- [ ] - Foot locking.
- [ ] - Pelvis adjustment.
- [ ] - Knee alignment.
- [ ] - Seated foot placement.
- [ ] - Spine alignment.
- [ ] - Shoulder alignment.
- [ ] - Wrist orientation.
- [ ] - Head look-at.
- [ ] - Joint limits.
- [ ] Fix floating feet, foot sliding, unnatural turning, and floor penetration.
- [ ] Use character-specific body measurements.
- [ ] Do not stretch limbs to unreachable targets.
- [ ] Reposition characters when required.

## Phase 13 — LOCOMOTION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement natural movement:
- [ ] - Idle.
- [ ] - Walking.
- [ ] - Running where appropriate.
- [ ] - Turning.
- [ ] - Slow approach.
- [ ] - Natural acceleration.
- [ ] - Natural deceleration.
- [ ] - Stair traversal.
- [ ] - Safe stopping.
- [ ] - Walking while carrying objects.
- [ ] Match animation speed to movement speed.
- [ ] Prevent moonwalking, teleportation, clipping, and sudden rotation.

## Phase 14 — UNIVERSAL FURNITURE ANCHORS

- Status: Partially implemented / acceptance pending.
- Dependencies: 5.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend existing furniture-local anchors.
- [ ] Support:
- [ ] - Approach.
- [ ] - Standing.
- [ ] - Seat.
- [ ] - Backrest.
- [ ] - Entry.
- [ ] - Exit.
- [ ] - Left hand.
- [ ] - Right hand.
- [ ] - Left foot.
- [ ] - Right foot.
- [ ] - Look-at.
- [ ] - Object grip.
- [ ] - Keyboard.
- [ ] - Mouse.
- [ ] - Monitor.
- [ ] Use actual furniture transforms.
- [ ] Anchors must remain valid after moving, rotating, scaling, duplicating, saving, and reloading furniture.

## Phase 15 — ANCHOR DEBUG MODE

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create developer-only visualization.
- [ ] Display:
- [ ] - Furniture axes.
- [ ] - Interaction anchors.
- [ ] - Character skeleton.
- [ ] - IK targets.
- [ ] - Navigation paths.
- [ ] - Collision boundaries.
- [ ] - Occupancy slots.
- [ ] - Reachability.
- [ ] - Prop grip targets.
- [ ] Use distinct colors.
- [ ] Hide debug helpers during normal operation.

## Phase 16 — CALIBRATION EDITOR

- Status: Not verified / remaining.
- Dependencies: 14, 15.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement a persistent Interaction Calibration Editor.
- [ ] Allow:
- [ ] - Character selection.
- [ ] - Furniture selection.
- [ ] - Animation preview.
- [ ] - Anchor adjustment.
- [ ] - Seat height adjustment.
- [ ] - Pelvis adjustment.
- [ ] - Hand target adjustment.
- [ ] - Foot target adjustment.
- [ ] - Finger pose adjustment.
- [ ] - Character rotation.
- [ ] - Prop grip adjustment.
- [ ] - Reachability testing.
- [ ] - Save.
- [ ] - Reset.
- [ ] - Undo.
- [ ] - Redo.
- [ ] Store reusable furniture defaults and character-specific overrides.

## Phase 17 — UNIVERSAL PROP SYSTEM

- Status: Not verified / remaining.
- Dependencies: 11, 14.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Support:
- [ ] - Coffee cup.
- [ ] - Glass.
- [ ] - Smartphone.
- [ ] - Book.
- [ ] - Document.
- [ ] - Pen.
- [ ] - Clipboard.
- [ ] - Laptop.
- [ ] - Plate.
- [ ] - Bowl.
- [ ] - Spoon.
- [ ] - Fork.
- [ ] - Food.
- [ ] - Billiard cue.
- [ ] - Shopping bag.
- [ ] - Grocery basket.
- [ ] Implement pickup, grip, carry, use, transfer, put down, and cleanup.
- [ ] Attach props to calibrated hand bone transforms.
- [ ] Synchronize prop events with animations.
- [ ] Prevent floating and duplicate objects.

## Phase 18 — WORKSTATION INTERACTION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve existing workstation fixes.
- [ ] Enhance:
- [ ] - Natural sitting.
- [ ] - Keyboard reach.
- [ ] - Individual finger typing.
- [ ] - Mouse movement.
- [ ] - Mouse clicking.
- [ ] - Reading monitor.
- [ ] - Reviewing documents.
- [ ] - Thinking.
- [ ] - Writing.
- [ ] - Adjusting glasses.
- [ ] - Adjusting headphones.
- [ ] - Stretching.
- [ ] Use independent working animation sequences.
- [ ] Do not leave employees motionless at workstations.

## Phase 19 — COFFEE INTERACTION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve existing coffee machine improvements.
- [ ] Enhance the complete sequence:
- [ ] Approach → align → collect cup → position cup → press button → wait → collect coffee → drink → carry or put down → exit.
- [ ] Use finger grip poses.
- [ ] Maintain appropriate cup orientation.
- [ ] Avoid stools and counter collisions.

## Phase 20 — SOFA INTERACTION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Approach.
- [ ] - Reserve seat.
- [ ] - Sit.
- [ ] - Relax.
- [ ] - Lean backward.
- [ ] - Read book.
- [ ] - Use smartphone.
- [ ] - Talk.
- [ ] - Adjust posture.
- [ ] - Stand.
- [ ] - Exit.
- [ ] Prevent overlapping occupants and floating characters.

## Phase 21 — MEETING ROOM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Meeting invitation.
- [ ] - Navigation.
- [ ] - Chair reservation.
- [ ] - Sitting.
- [ ] - Listening.
- [ ] - Speaking.
- [ ] - Taking notes.
- [ ] - Reviewing documents.
- [ ] - Using laptop.
- [ ] - Presentation.
- [ ] - Looking at speaker.
- [ ] - Standing.
- [ ] - Leaving.
- [ ] Connect actual multi-agent meeting events to visual speaking indicators.
- [ ] Clearly label simulated meetings.
- [ ] Avoid synchronized gestures.

## Phase 22 — BILLIARD SYSTEM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Cue pickup.
- [ ] - Finger grip.
- [ ] - Shooting positions.
- [ ] - Supporting hand placement.
- [ ] - Aiming.
- [ ] - Cue strike.
- [ ] - Ball physics.
- [ ] - Alternating turns.
- [ ] - Waiting positions.
- [ ] - Cue return.
- [ ] Synchronize actual cue-ball contact with ball movement.
- [ ] Prevent table penetration.

## Phase 23 — PRAYER ROOM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement optional and respectful prayer simulation.
- [ ] Support appropriate sequences of:
- [ ] - Standing.
- [ ] - Takbir.
- [ ] - Qiyam.
- [ ] - Ruku.
- [ ] - Iktidal.
- [ ] - Sujud.
- [ ] - Sitting between prostrations.
- [ ] - Final sitting.
- [ ] - Salam.
- [ ] Use floor-contact IK.
- [ ] Respect configured prayer direction and sequence.
- [ ] Do not infer religious identity from character appearance or name.
- [ ] Prayer activities must be configurable and optional.

## Phase 24 — DINING SYSTEM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Obtain food.
- [ ] - Carry food.
- [ ] - Reserve dining seat.
- [ ] - Place plate.
- [ ] - Sit.
- [ ] - Use utensils.
- [ ] - Eat.
- [ ] - Drink.
- [ ] - Finish meal.
- [ ] - Clear table.
- [ ] - Leave.
- [ ] Use actual props and calibrated grips.
- [ ] Do not make characters eat empty air.

## Phase 25 — DOORS AND ADDITIONAL FURNITURE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement appropriate interactions for:
- [ ] - Doors.
- [ ] - Refrigerators.
- [ ] - Bookshelves.
- [ ] - Kitchen counters.
- [ ] - Water dispensers.
- [ ] - Cabinets.
- [ ] - Printers.
- [ ] - Reception desks.
- [ ] - Benches.
- [ ] - Lounge chairs.
- [ ] - Presentation screens.
- [ ] Doors must synchronize animation, collision, and navigation states.
- [ ] Use furniture reservations where necessary.

## Phase 26 — UNIVERSAL INTERACTION LIFECYCLE

- Status: Partially implemented / acceptance pending.
- Dependencies: 14, 17.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] RESERVE → NAVIGATE → ALIGN → ENTER → INTERACT → EXIT → RELEASE
- [ ] Each stage must support:
- [ ] - Validation.
- [ ] - Reachability.
- [ ] - Occupancy.
- [ ] - Collision.
- [ ] - Animation completion.
- [ ] - Prop events.
- [ ] - Timeout.
- [ ] - Cancellation.
- [ ] - Recovery.
- [ ] Prevent permanently stuck characters.
- [ ] Release reserved furniture when interrupted.
- [ ] Visual interaction cancellation must not cancel actual AI jobs.

## Phase 27 — INDEPENDENT EMPLOYEE BEHAVIOR

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Every employee must have independent:
- [ ] - Activity timer.
- [ ] - Random seed.
- [ ] - Work schedule.
- [ ] - Break schedule.
- [ ] - Hunger simulation.
- [ ] - Energy simulation.
- [ ] - Personality.
- [ ] - Activity history.
- [ ] - Movement destination.
- [ ] - Animation phase.
- [ ] - Activity cooldown.
- [ ] Use utility-based AI or compatible behavior trees.
- [ ] Do not use LLM calls for every ordinary movement decision.
- [ ] Avoid excessive autonomous walking.

## Phase 28 — ANTI-SYNCHRONIZATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Prevent employees from performing identical activities simultaneously.
- [ ] Implement:
- [ ] - Independent random timers.
- [ ] - Staggered work sessions.
- [ ] - Staggered breaks.
- [ ] - Staggered meals.
- [ ] - Randomized animation phases.
- [ ] - Weighted activity selection.
- [ ] - Occupancy limits.
- [ ] - Minimum activity durations.
- [ ] - Activity history penalties.
- [ ] Suggested configurable defaults:
- [ ] - Maximum two ordinary simultaneous breaks.
- [ ] - Maximum two coffee users, subject to capacity.
- [ ] - Maximum three dining employees.
- [ ] - Maximum two active billiard players per table.
- [ ] Explicit meetings and group commands may override ordinary activity limits.

## Phase 29 — LIVE WORKSTATION MONITORS

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use optimized dynamic Three.js textures.
- [ ] Display actual authorized work information.
- [ ] Programmer:
- [ ] - Current source file.
- [ ] - Code changes.
- [ ] - Terminal output.
- [ ] - Test results.
- [ ] Data Entry Specialist:
- [ ] - Spreadsheet.
- [ ] - Browser automation.
- [ ] - Record counts.
- [ ] - Current workflow.
- [ ] Other employees:
- [ ] - Project dashboards.
- [ ] - Research documents.
- [ ] - Design artifacts.
- [ ] - Test reports.
- [ ] - Office layouts.
- [ ] - Administrative records.
- [ ] Do not fabricate actual work.
- [ ] Use idle desktops or clearly labeled simulation when no actual task is running.
- [ ] Protect passwords, tokens, and confidential information.
- [ ] Allow clicking monitors to open detailed workspaces.

## Phase 30 — CHARACTER AVATARS AND PRIVATE CHAT

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Generate character portraits from actual 3D models.
- [ ] Replace initial-based avatars with actual character portraits.
- [ ] Left-clicking a character must display:
- [ ] - Selection ring.
- [ ] - Character portrait.
- [ ] - Name.
- [ ] - Role.
- [ ] - Current activity.
- [ ] - Actual task status.
- [ ] - Floating interaction bubble.
- [ ] Actions:
- [ ] - Private Chat.
- [ ] - Move.
- [ ] - Assign Task.
- [ ] - View Profile.
- [ ] - Follow CEO.
- [ ] - Stop Following.
- [ ] - Go to Workstation.
- [ ] - Take a Break.
- [ ] - Sit.
- [ ] - Stand.
- [ ] - Manual Control.
- [ ] - Return to Autonomous Mode.
- [ ] Persist private conversations.
- [ ] Use short world-space messages and an expandable chat panel.

## Phase 31 — RTS CHARACTER CONTROL

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement Warcraft III-inspired controls.
- [ ] Support:
- [ ] - Left-click selection.
- [ ] - Move button.
- [ ] - M shortcut.
- [ ] - Left-click destination.
- [ ] - Right-click direct movement.
- [ ] - Shift waypoint queue.
- [ ] - S stop.
- [ ] - H hold position.
- [ ] - Ctrl multi-selection.
- [ ] - Selection rectangle.
- [ ] - Group formation.
- [ ] - Follow CEO.
- [ ] - Destination markers.
- [ ] - Path previews.
- [ ] - Furniture targeting.
- [ ] - Floor navigation.
- [ ] - Outdoor navigation.
- [ ] Do not teleport characters.
- [ ] Prevent input conflicts with camera controls, Build Mode, chat, editor, and terminal.

## Phase 32 — CHARACTER PICKUP AND DRAGGING

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve Honkai Impact-inspired interaction.
- [ ] Support:
- [ ] - Click and hold.
- [ ] - Pickup.
- [ ] - Surprise reaction.
- [ ] - Playful struggle.
- [ ] - Arm and leg movement.
- [ ] - Finger movement.
- [ ] - Hair secondary motion.
- [ ] - Safe release.
- [ ] - Landing.
- [ ] - Balance recovery.
- [ ] - Personality-specific reactions.
- [ ] Cancel furniture interactions safely.
- [ ] Actual AI jobs must continue.

## Phase 33 — ANIMATION PREVIEW STUDIO

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement developer animation tools.
- [ ] Support:
- [ ] - Character selection.
- [ ] - Animation selection.
- [ ] - Hand pose selection.
- [ ] - Furniture selection.
- [ ] - Prop selection.
- [ ] - Play.
- [ ] - Pause.
- [ ] - Loop.
- [ ] - Playback speed.
- [ ] - Frame scrubbing.
- [ ] - Skeleton visualization.
- [ ] - IK toggles.
- [ ] - Camera presets.
- [ ] - Close-up hand view.
- [ ] Report actual missing clips.

## Phase 34 — LIVING WORLD PRIMARY OBJECTIVE

- Status: Not verified / remaining.
- Dependencies: 4, 35.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Replace the current isolated floating office presentation with a continuous, grounded 3D city environment.
- [ ] The existing Nexxus HQ must remain fully functional.
- [ ] The office must no longer appear suspended in empty purple space.
- [ ] Create an actual surrounding world containing:
- [ ] - Terrain.
- [ ] - Streets.
- [ ] - Sidewalks.
- [ ] - Intersections.
- [ ] - Buildings.
- [ ] - Houses.
- [ ] - Apartments.
- [ ] - Trees.
- [ ] - Parks.
- [ ] - Supermarket.
- [ ] - Shopping mall.
- [ ] - Bus station.
- [ ] - Restaurants.
- [ ] - Cafes.
- [ ] - Parking areas.
- [ ] - Moving vehicles.
- [ ] - Pedestrians.
- [ ] - Public transportation.
- [ ] Preserve the existing office interior and all three floors.
- [ ] Do not replace the actual interactive office with a static city image.

## Phase 35 — WORLD SCALE AND CITY MASTER PLAN

- Status: Not verified / remaining.
- Dependencies: 4.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Build a compact, expandable city district.
- [ ] Suggested initial world size:
- [ ] - Approximately 400 × 400 meters.
- [ ] - Configurable world boundaries.
- [ ] - Consistent real-world scale.
- [ ] Treat this as a starting configuration, not a mandatory fixed dimension.
- [ ] Create connected districts:
- [ ] - Nexxus Corporate District.
- [ ] - Residential District.
- [ ] - Commercial District.
- [ ] - Shopping District.
- [ ] - Transportation District.
- [ ] - Recreation District.
- [ ] Design the city around the existing Nexxus HQ.
- [ ] Provide room for future expansion.
- [ ] Do not create a massive empty world merely to increase map size.
- [ ] Prioritize density, believable scale, and performance.

## Phase 36 — TERRAIN AND WORLD GROUND

- Status: Not verified / remaining.
- Dependencies: 35.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement continuous world terrain.
- [ ] Support:
- [ ] - Asphalt roads.
- [ ] - Concrete sidewalks.
- [ ] - Grass.
- [ ] - Soil.
- [ ] - Pavement.
- [ ] - Parking surfaces.
- [ ] - Curbs.
- [ ] - Pedestrian paths.
- [ ] - Landscaped areas.
- [ ] Ensure buildings and props sit naturally on the terrain.
- [ ] Prevent floating buildings, overlapping surfaces, and visible gaps.
- [ ] Use optimized PBR materials.
- [ ] Add subtle terrain variation where appropriate.

## Phase 37 — NEXXUS HQ EXTERIOR

- Status: Not verified / remaining.
- Dependencies: 36.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Build a complete exterior around the existing headquarters.
- [ ] Include:
- [ ] - Modern glass facade.
- [ ] - Corporate architecture.
- [ ] - Three-floor exterior structure.
- [ ] - Roof.
- [ ] - Exterior walls.
- [ ] - Entrance doors.
- [ ] - Nexxus logo.
- [ ] - Reception entrance.
- [ ] - Exterior lighting.
- [ ] - Landscaping.
- [ ] - Parking lot.
- [ ] - Employee drop-off area.
- [ ] - Pedestrian entrance.
- [ ] - Security entrance where appropriate.
- [ ] The exterior must align with the existing interior dimensions.
- [ ] Do not change the existing room layout unnecessarily.
- [ ] When entering interior mode, hide relevant roof and exterior sections using a cutaway system.

## Phase 38 — CITY BUILDING SYSTEM

- Status: Not verified / remaining.
- Dependencies: 35, 36.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create modular building assets.
- [ ] Support:
- [ ] - Office buildings.
- [ ] - Residential houses.
- [ ] - Apartment buildings.
- [ ] - Hotels.
- [ ] - Commercial shops.
- [ ] - Restaurants.
- [ ] - Cafes.
- [ ] - Supermarkets.
- [ ] - Shopping malls.
- [ ] - Bus stations.
- [ ] - Parking structures.
- [ ] Use varied:
- [ ] - Building heights.
- [ ] - Facades.
- [ ] - Roofs.
- [ ] - Windows.
- [ ] - Doors.
- [ ] - Materials.
- [ ] - Colors.
- [ ] - Exterior lighting.
- [ ] - Signage.
- [ ] Avoid obvious identical building repetition.
- [ ] Use optimized geometry and reusable modular components.

## Phase 39 — RESIDENTIAL DISTRICT

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create a residential neighborhood.
- [ ] Include:
- [ ] - Modern houses.
- [ ] - Small houses.
- [ ] - Townhouses.
- [ ] - Apartment buildings.
- [ ] - Gardens.
- [ ] - Driveways.
- [ ] - Fences.
- [ ] - Trees.
- [ ] - Streetlights.
- [ ] - Parked vehicles.
- [ ] - Pedestrian paths.
- [ ] Allow employee residences to be configured.
- [ ] Employees may have assigned homes or apartments.
- [ ] Support optional home interiors in selected accessible residences.
- [ ] Do not require every decorative house to contain a fully simulated interior.

## Phase 40 — SUPERMARKET

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create a functional supermarket location.
- [ ] Exterior:
- [ ] - Building.
- [ ] - Signage.
- [ ] - Entrance.
- [ ] - Parking.
- [ ] - Shopping carts.
- [ ] - Loading area.
- [ ] Accessible interior:
- [ ] - Product shelves.
- [ ] - Grocery aisles.
- [ ] - Refrigerators.
- [ ] - Checkout counters.
- [ ] - Shopping baskets.
- [ ] - Shopping carts.
- [ ] Employee activities:
- [ ] - Travel to supermarket.
- [ ] - Enter.
- [ ] - Browse.
- [ ] - Pick up basket.
- [ ] - Select products.
- [ ] - Queue at checkout.
- [ ] - Complete simulated purchase.
- [ ] - Carry shopping bag.
- [ ] - Leave.
- [ ] Use fictional products and simulated currency.
- [ ] Do not perform real purchases.

## Phase 41 — SHOPPING MALL

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create a modern shopping mall.
- [ ] Include:
- [ ] - Main entrance.
- [ ] - Glass facade.
- [ ] - Parking.
- [ ] - Shopping corridors.
- [ ] - Selected accessible stores.
- [ ] - Clothing store.
- [ ] - Electronics store.
- [ ] - Food court.
- [ ] - Cafe.
- [ ] - Seating.
- [ ] - Escalator or elevator where supported.
- [ ] Employees may:
- [ ] - Visit mall.
- [ ] - Walk through accessible areas.
- [ ] - Browse stores.
- [ ] - Eat.
- [ ] - Drink coffee.
- [ ] - Relax.
- [ ] - Purchase simulated items.
- [ ] Do not require all decorative storefronts to have full interiors.
- [ ] Clearly distinguish accessible locations from decorative buildings.

## Phase 42 — RESTAURANTS AND CAFES

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create external dining destinations.
- [ ] Include:
- [ ] - Restaurant.
- [ ] - Cafe.
- [ ] - Outdoor seating.
- [ ] - Counters.
- [ ] - Tables.
- [ ] - Chairs.
- [ ] - Menus.
- [ ] - Decorative food props.
- [ ] Employees may visit during configured breaks or after office hours.
- [ ] Reuse the existing dining and coffee interaction systems.
- [ ] Respect occupancy limits.

## Phase 43 — BUS STATION AND BUS STOPS

- Status: Not verified / remaining.
- Dependencies: 44, 45, 46, 49, 50.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create a functional public transportation environment.
- [ ] Include:
- [ ] - Bus station.
- [ ] - Bus shelters.
- [ ] - Bus stop signs.
- [ ] - Benches.
- [ ] - Passenger waiting areas.
- [ ] - Bus bays.
- [ ] - Route signage.
- [ ] - Pedestrian connections.
- [ ] Implement:
- [ ] - Bus arrival.
- [ ] - Bus stopping.
- [ ] - Door opening.
- [ ] - Passenger boarding.
- [ ] - Passenger seating.
- [ ] - Door closing.
- [ ] - Bus departure.
- [ ] - Passenger disembarking.
- [ ] Use valid entry and exit anchors.
- [ ] Support configurable bus routes.
- [ ] Do not teleport passengers during visible boarding sequences.

## Phase 44 — ROAD NETWORK

- Status: Not verified / remaining.
- Dependencies: 35, 36.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement a connected road graph.
- [ ] Support:
- [ ] - Two-way roads.
- [ ] - One-way roads where appropriate.
- [ ] - Intersections.
- [ ] - Lane centerlines.
- [ ] - Turn connections.
- [ ] - Stop lines.
- [ ] - Traffic lights.
- [ ] - Pedestrian crossings.
- [ ] - Parking entrances.
- [ ] - Bus lanes where appropriate.
- [ ] Use left-hand traffic as the configurable default for an Indonesia-inspired city.
- [ ] Validate lane connectivity.
- [ ] Prevent vehicles from driving through buildings or sidewalks.

## Phase 45 — VEHICLE ASSETS

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create or integrate optimized vehicle models.
- [ ] Support:
- [ ] - Sedan.
- [ ] - Hatchback.
- [ ] - SUV.
- [ ] - Taxi.
- [ ] - Motorcycle.
- [ ] - City bus.
- [ ] - Delivery van.
- [ ] - Small truck.
- [ ] Use legally compatible assets.
- [ ] Provide variations in color and appearance.
- [ ] Support:
- [ ] - Wheel rotation.
- [ ] - Steering rotation.
- [ ] - Headlights.
- [ ] - Brake lights.
- [ ] - Turn signals where practical.
- [ ] - Vehicle doors where required.
- [ ] - Passenger seats.
- [ ] Do not use copyrighted vehicle branding without appropriate rights.

## Phase 46 — TRAFFIC SIMULATION

- Status: Not verified / remaining.
- Dependencies: 44, 45, 47.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement lightweight vehicle traffic simulation.
- [ ] Each vehicle must have:
- [ ] - Current lane.
- [ ] - Destination.
- [ ] - Route.
- [ ] - Speed.
- [ ] - Acceleration.
- [ ] - Braking distance.
- [ ] - Vehicle spacing.
- [ ] - Intersection behavior.
- [ ] - Parking behavior.
- [ ] Support:
- [ ] - Following traffic.
- [ ] - Stopping at red lights.
- [ ] - Yielding.
- [ ] - Turning.
- [ ] - Avoiding collisions.
- [ ] - Entering parking.
- [ ] - Leaving parking.
- [ ] - Bus stops.
- [ ] Use deterministic traffic logic rather than LLM calls.
- [ ] Avoid synchronized vehicle movement.
- [ ] Use configurable traffic density.

## Phase 47 — TRAFFIC LIGHTS AND INTERSECTIONS

- Status: Not verified / remaining.
- Dependencies: 44.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement functional traffic lights.
- [ ] Support:
- [ ] - Red.
- [ ] - Yellow.
- [ ] - Green.
- [ ] - Pedestrian crossing signals.
- [ ] - Intersection phase timing.
- [ ] - Safe transition intervals.
- [ ] Vehicles must obey traffic signals.
- [ ] Pedestrians must use appropriate crossing opportunities.
- [ ] Prevent conflicting traffic flows.
- [ ] Avoid permanent intersection deadlocks.

## Phase 48 — PARKING SYSTEM

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement parking areas.
- [ ] Support:
- [ ] - Nexxus employee parking.
- [ ] - Visitor parking.
- [ ] - Mall parking.
- [ ] - Supermarket parking.
- [ ] - Residential parking.
- [ ] - Bus parking.
- [ ] Each parking slot must have:
- [ ] - Position.
- [ ] - Rotation.
- [ ] - Occupancy.
- [ ] - Entry route.
- [ ] - Exit route.
- [ ] Vehicles may enter, park, remain stationary, and leave.
- [ ] Prevent overlapping parked vehicles.

## Phase 49 — PEDESTRIAN SYSTEM

- Status: Not verified / remaining.
- Dependencies: 44, 47, 50.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create lightweight background pedestrians.
- [ ] Support:
- [ ] - Walking on sidewalks.
- [ ] - Waiting at crossings.
- [ ] - Crossing roads.
- [ ] - Entering accessible destinations.
- [ ] - Sitting on benches.
- [ ] - Waiting at bus stops.
- [ ] - Walking in parks.
- [ ] Use varied appearances and independent animation phases.
- [ ] Background pedestrians are simulated NPCs, not additional autonomous AI employees.
- [ ] Do not call an LLM for background pedestrian behavior.
- [ ] Use lower-cost character rigs and LOD.

## Phase 50 — CITY NAVIGATION

- Status: Not verified / remaining.
- Dependencies: 14, 35, 44.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend the existing office navigation system.
- [ ] Support:
- [ ] - Interior navigation.
- [ ] - Outdoor navigation.
- [ ] - Sidewalks.
- [ ] - Pedestrian crossings.
- [ ] - Building entrances.
- [ ] - Stairs.
- [ ] - Elevators.
- [ ] - Bus stops.
- [ ] - Parking areas.
- [ ] - Accessible interiors.
- [ ] Use connected navigation regions.
- [ ] Allow characters to travel from Nexxus HQ to external destinations.
- [ ] Prevent walking through walls, vehicles, buildings, and inaccessible terrain.
- [ ] Support safe cross-region navigation.

## Phase 51 — EMPLOYEE COMMUTING

- Status: Not verified / remaining.
- Dependencies: 39, 43, 50, 54.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement optional employee commuting simulation.
- [ ] Support:
- [ ] - Home to office.
- [ ] - Office to home.
- [ ] - Walking.
- [ ] - Bus transportation.
- [ ] - Personal vehicle transportation where implemented.
- [ ] Employees should not all arrive or leave simultaneously.
- [ ] Use staggered schedules.
- [ ] The CEO may configure:
- [ ] - Home location.
- [ ] - Preferred transportation.
- [ ] - Arrival time.
- [ ] - Departure time.
- [ ] - Lifestyle preferences.
- [ ] Commuting is visual simulation.
- [ ] Actual server-side AI jobs must continue independently.

## Phase 52 — EMPLOYEE OUTDOOR ACTIVITIES

- Status: Not verified / remaining.
- Dependencies: 27, 50.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Employees may optionally:
- [ ] - Visit supermarket.
- [ ] - Visit mall.
- [ ] - Visit cafe.
- [ ] - Visit restaurant.
- [ ] - Walk in park.
- [ ] - Sit outdoors.
- [ ] - Wait for bus.
- [ ] - Return home.
- [ ] - Return to office.
- [ ] Use independent schedules and personality preferences.
- [ ] Do not send all employees outside simultaneously.
- [ ] Employees with actual running tasks should normally prioritize work-related visual behavior.
- [ ] Provide configurable outdoor activity frequency.

## Phase 53 — CITY PARK AND LANDSCAPING

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create landscaped outdoor spaces.
- [ ] Include:
- [ ] - Trees.
- [ ] - Grass.
- [ ] - Flowers.
- [ ] - Bushes.
- [ ] - Planters.
- [ ] - Benches.
- [ ] - Walking paths.
- [ ] - Small pond where appropriate.
- [ ] - Decorative fountains.
- [ ] - Streetlights.
- [ ] - Public seating.
- [ ] Implement subtle wind animation.
- [ ] Use instanced vegetation.
- [ ] Avoid excessive vegetation geometry.
- [ ] Employees may walk, sit, relax, and socialize in the park.

## Phase 54 — DAY AND NIGHT SYSTEM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend the existing office clock into a world clock.
- [ ] Support:
- [ ] - Morning.
- [ ] - Midday.
- [ ] - Afternoon.
- [ ] - Sunset.
- [ ] - Evening.
- [ ] - Night.
- [ ] Synchronize:
- [ ] - Sun position.
- [ ] - Ambient lighting.
- [ ] - Shadows.
- [ ] - Sky appearance.
- [ ] - Building lights.
- [ ] - Streetlights.
- [ ] - Vehicle headlights.
- [ ] - Store operating hours.
- [ ] - Employee schedules.
- [ ] Use Asia/Jakarta as the configurable default timezone.
- [ ] Support real-time and accelerated simulation modes.
- [ ] Do not interrupt actual AI execution based on visual time.

## Phase 55 — WEATHER SYSTEM

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement configurable visual weather.
- [ ] Support:
- [ ] - Clear.
- [ ] - Partly cloudy.
- [ ] - Cloudy.
- [ ] - Light rain.
- [ ] - Heavy rain where performance permits.
- [ ] - Fog where appropriate.
- [ ] Add:
- [ ] - Moving clouds.
- [ ] - Rain particles.
- [ ] - Wet road appearance.
- [ ] - Subtle wind.
- [ ] - Appropriate lighting changes.
- [ ] Weather must be labeled as simulated unless connected to a verified real-world weather source.
- [ ] Do not require external weather API subscriptions.

## Phase 56 — AMBIENT CITY AUDIO

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement optional spatial ambient audio.
- [ ] Support:
- [ ] - Traffic.
- [ ] - Vehicle engines.
- [ ] - Bus arrival.
- [ ] - City ambience.
- [ ] - Birds.
- [ ] - Wind.
- [ ] - Rain.
- [ ] - Office ambience.
- [ ] - Coffee machine.
- [ ] - Keyboard typing.
- [ ] - Door sounds.
- [ ] Use original or appropriately licensed audio.
- [ ] Provide volume controls.
- [ ] Respect browser autoplay restrictions.
- [ ] Do not play audio unexpectedly before user interaction.

## Phase 57 — WORLD CAMERA MODES

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement seamless camera modes:
- [ ] - City Overview.
- [ ] - District View.
- [ ] - HQ Exterior.
- [ ] - Office Interior.
- [ ] - Floor View.
- [ ] - Room View.
- [ ] - Character Follow.
- [ ] - Free Camera.
- [ ] - Cinematic View.
- [ ] Support smooth zoom and camera transitions.
- [ ] Allow zooming from city overview into the existing office.
- [ ] Preserve existing floor selection.
- [ ] Do not reset character activities during camera transitions.

## Phase 58 — ROOF AND CUTAWAY SYSTEM

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Roof visible in exterior mode.
- [ ] - Roof hidden in interior mode.
- [ ] - Exterior walls visible in city view.
- [ ] - Relevant walls hidden in cutaway view.
- [ ] - Floor-specific visibility.
- [ ] - Room focus.
- [ ] - Automatic camera-facing wall cutaway where supported.
- [ ] The HQ must appear as a complete building when viewed from outside.
- [ ] The interior must remain accessible.
- [ ] Do not show all room labels at city zoom levels.

## Phase 59 — WORLD MAP AND MINIMAP

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement a city minimap.
- [ ] Display:
- [ ] - Nexxus HQ.
- [ ] - Roads.
- [ ] - Houses.
- [ ] - Apartments.
- [ ] - Mall.
- [ ] - Supermarket.
- [ ] - Bus station.
- [ ] - Park.
- [ ] - Cafes.
- [ ] - Restaurants.
- [ ] - Employee positions.
- [ ] - Selected character.
- [ ] - Current destination.
- [ ] Support clicking locations to focus the camera.
- [ ] Support destination selection.
- [ ] Provide map filters.
- [ ] Avoid excessive labels.

## Phase 60 — WORLD EXPLORER INTERFACE

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend the existing sidebar without removing current modules.
- [ ] Add a World or City section.
- [ ] Suggested navigation:
- [ ] - Office.
- [ ] - World.
- [ ] - Employees.
- [ ] - Projects.
- [ ] - Tasks.
- [ ] - To-Do List.
- [ ] - Developer Workspace.
- [ ] - Browser Workspace.
- [ ] - Files.
- [ ] - Build Mode.
- [ ] - Activity.
- [ ] - AI Settings.
- [ ] - Company.
- [ ] World interface:
- [ ] - City map.
- [ ] - Location directory.
- [ ] - Transportation.
- [ ] - Employee locations.
- [ ] - Weather.
- [ ] - World time.
- [ ] - World settings.
- [ ] - Traffic density.
- [ ] - City simulation controls.
- [ ] Preserve existing premium Nexxus dark-purple styling.

## Phase 61 — WORLD BUILD MODE

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend Build Mode with a separate World Editing mode.
- [ ] Support:
- [ ] - Place buildings.
- [ ] - Move buildings.
- [ ] - Rotate buildings.
- [ ] - Place trees.
- [ ] - Place streetlights.
- [ ] - Place benches.
- [ ] - Place parking props.
- [ ] - Place decorative objects.
- [ ] - Edit accessible destinations.
- [ ] - Edit landscaping.
- [ ] - Edit supported road segments.
- [ ] Validate placement.
- [ ] Prevent buildings from blocking roads and navigation.
- [ ] Rebuild affected navigation regions after approved changes.
- [ ] Support undo, redo, save, and layout history.
- [ ] Keep interior Build Mode separate from world editing.

## Phase 62 — AI INTERIOR AND CITY DESIGNER

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Extend the existing Interior Designer role.
- [ ] Support:
- [ ] - Office interior proposals.
- [ ] - HQ exterior proposals.
- [ ] - Garden proposals.
- [ ] - Commercial district proposals.
- [ ] - Residential district proposals.
- [ ] - Park proposals.
- [ ] - City expansion proposals.
- [ ] The AI must present options before applying major changes.
- [ ] Provide:
- [ ] - Proposal preview.
- [ ] - Estimated asset requirements.
- [ ] - Collision validation.
- [ ] - Navigation validation.
- [ ] - Performance impact.
- [ ] - Approval.
- [ ] - Rejection.
- [ ] - Revision.
- [ ] - Rollback.
- [ ] Do not autonomously destroy existing layouts.

## Phase 63 — WORLD ASSET PIPELINE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use optimized 3D assets.
- [ ] Potential asset sources:
- [ ] - Poly Haven.
- [ ] - Kenney.
- [ ] - Blender-generated original assets.
- [ ] - Compatible Sketchfab assets.
- [ ] - Compatible BlenderKit assets.
- [ ] - Other appropriately licensed assets.
- [ ] Verify each asset license before commercial distribution.
- [ ] Maintain an asset manifest containing:
- [ ] - Asset name.
- [ ] - Source.
- [ ] - License.
- [ ] - Attribution.
- [ ] - Original author.
- [ ] - Modification status.
- [ ] - Triangle count.
- [ ] - Texture resolution.
- [ ] - LOD levels.
- [ ] Do not download or purchase paid assets without approval.
- [ ] Do not use unlicensed proprietary game assets.

## Phase 64 — WORLD STREAMING AND LOD

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Do not render the entire city at maximum detail simultaneously.
- [ ] Implement:
- [ ] - Spatial world chunks.
- [ ] - Distance-based loading.
- [ ] - Frustum culling.
- [ ] - Building LOD.
- [ ] - Vehicle LOD.
- [ ] - Pedestrian LOD.
- [ ] - Vegetation instancing.
- [ ] - Shared materials.
- [ ] - Texture atlases.
- [ ] - Compressed textures.
- [ ] - Geometry merging.
- [ ] - Asset caching.
- [ ] - Interior loading on demand.
- [ ] Unload or simplify distant areas.
- [ ] Preserve simulation state independently from rendered geometry.

## Phase 65 — WORLD SIMULATION PERFORMANCE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Separate simulation frequency from rendering frequency.
- [ ] Use configurable update rates for:
- [ ] - Traffic.
- [ ] - Pedestrians.
- [ ] - Employee schedules.
- [ ] - Public transportation.
- [ ] - Weather.
- [ ] - Building lights.
- [ ] - Navigation.
- [ ] - Distant activities.
- [ ] Use Web Workers where beneficial.
- [ ] Do not persist every vehicle or pedestrian animation frame.
- [ ] Do not broadcast every traffic movement through Socket.IO.
- [ ] Use deterministic local simulation for decorative city activity.
- [ ] Persist meaningful employee and world state.

## Phase 66 — GRAPHICS QUALITY SETTINGS

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Provide:
- [ ] LOW:
- [ ] - Simplified buildings.
- [ ] - Limited traffic.
- [ ] - Limited pedestrians.
- [ ] - Reduced shadows.
- [ ] - Reduced vegetation.
- [ ] - Reduced IK updates.
- [ ] MEDIUM:
- [ ] - Moderate traffic.
- [ ] - Moderate pedestrians.
- [ ] - Balanced textures.
- [ ] - Dynamic lighting.
- [ ] - Detailed nearby buildings.
- [ ] HIGH:
- [ ] - Higher building detail.
- [ ] - Detailed nearby characters.
- [ ] - Improved shadows.
- [ ] - More vegetation.
- [ ] - More traffic.
- [ ] ULTRA:
- [ ] - Highest supported visual quality.
- [ ] - Advanced lighting where supported.
- [ ] - Detailed nearby environments.
- [ ] - Enhanced effects.
- [ ] Provide independent settings for shadows, reflections, weather, traffic density, pedestrian density, render distance, and monitor quality.
- [ ] Do not enable expensive settings by default on unsupported hardware.

## Phase 67 — OPENHANDS CODING SERVICE

- Status: Not verified / remaining.
- Dependencies: 74, 79.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use the official OpenHands Software Agent SDK where compatible.
- [ ] References:
- [ ] https://github.com/OpenHands/software-agent-sdk
- [ ] https://github.com/OpenHands/OpenHands
- [ ] https://docs.openhands.dev/sdk
- [ ] Implement actual isolated software development.
- [ ] The Programmer must be capable of:
- [ ] - Creating projects.
- [ ] - Editing files.
- [ ] - Writing code.
- [ ] - Running commands.
- [ ] - Installing authorized dependencies.
- [ ] - Creating databases.
- [ ] - Building APIs.
- [ ] - Running tests.
- [ ] - Debugging.
- [ ] - Producing deliverables.
- [ ] Use isolated workspaces.
- [ ] Do not allow generated code to access the VPS host or unrelated customer data.

## Phase 68 — DEVELOPER WORKSPACE

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement or complete:
- [ ] - Monaco Editor.
- [ ] - File explorer.
- [ ] - Code tabs.
- [ ] - Terminal.
- [ ] - Git integration.
- [ ] - Diff viewer.
- [ ] - Database explorer.
- [ ] - API explorer.
- [ ] - Testing center.
- [ ] - Live website preview.
- [ ] - Agent conversation.
- [ ] - Approval requests.
- [ ] - Build logs.
- [ ] - Artifacts.
- [ ] - ZIP export.
- [ ] Support:
- [ ] - New projects.
- [ ] - Authorized GitHub repositories.
- [ ] - ZIP import.
- [ ] - Existing project continuation.
- [ ] Prioritize verified Next.js, Express.js, Prisma, and PostgreSQL support.
- [ ] Do not claim unsupported development stacks are fully functional.

## Phase 69 — SKYVERN BROWSER AUTOMATION

- Status: Not verified / remaining.
- Dependencies: 74, 79.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use the official Skyvern repository where compatible.
- [ ] https://github.com/Skyvern-AI/skyvern
- [ ] Implement actual authorized browser automation.
- [ ] Support:
- [ ] - Login with authorized credentials.
- [ ] - Form filling.
- [ ] - CRM data entry.
- [ ] - Spreadsheet workflows.
- [ ] - Browser navigation.
- [ ] - Document processing.
- [ ] - File uploads.
- [ ] - File downloads.
- [ ] - Record verification.
- [ ] - Duplicate detection.
- [ ] - Error reporting.
- [ ] Prefer official destination APIs when available.
- [ ] Use deterministic browser automation when appropriate.
- [ ] Use Skyvern for supported flexible browser workflows.
- [ ] Do not bypass CAPTCHA, access controls, or website restrictions.

## Phase 70 — BROWSER WORKSPACE

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement:
- [ ] - Authorized browser preview.
- [ ] - Current URL.
- [ ] - Current workflow step.
- [ ] - Action history.
- [ ] - Screenshots.
- [ ] - Record progress.
- [ ] - Errors.
- [ ] - Pause.
- [ ] - Stop.
- [ ] - Retry.
- [ ] - Approval requests.
- [ ] - Human takeover where supported.
- [ ] - Deliverables.
- [ ] Never display fake browser activity.

## Phase 71 — DATA ENTRY PIPELINE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Support:
- [ ] - XLSX.
- [ ] - CSV.
- [ ] - PDF.
- [ ] - DOCX.
- [ ] - PNG.
- [ ] - JPG.
- [ ] Implement:
- [ ] 1. Source upload.
- [ ] 2. Data extraction.
- [ ] 3. Validation.
- [ ] 4. Duplicate detection.
- [ ] 5. Field mapping.
- [ ] 6. User review.
- [ ] 7. Test batch.
- [ ] 8. Approval.
- [ ] 9. Execution.
- [ ] 10. Destination verification.
- [ ] 11. Reconciliation.
- [ ] 12. Final report.
- [ ] Preserve original source files.
- [ ] Use idempotency to prevent duplicate records.
- [ ] Generate actual success, failed, skipped, duplicate, and review-required reports.

## Phase 72 — MULTI-AGENT COLLABORATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve and complete the nine AI employee roles.
- [ ] Project Manager coordinates assignments.
- [ ] Programmer develops software.
- [ ] UI/UX Designer creates design specifications and artifacts.
- [ ] Data Entry Specialist processes records.
- [ ] Researcher gathers authorized information.
- [ ] QA Engineer independently verifies outputs.
- [ ] Interior Designer creates layout proposals.
- [ ] Executive Assistant coordinates communication.
- [ ] Administrative Assistant manages administrative workflows.
- [ ] Employees must request missing information when required.
- [ ] Do not simulate actual collaboration using fake progress messages.

## Phase 73 — TO-DO LIST AND TASK DELEGATION

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement or complete persistent To-Do List functionality.
- [ ] Support:
- [ ] - CRUD.
- [ ] - Priorities.
- [ ] - Due dates.
- [ ] - Reminders.
- [ ] - Recurring items.
- [ ] - Subtasks.
- [ ] - Notes.
- [ ] - Attachments.
- [ ] - Employee assignment.
- [ ] - Project association.
- [ ] - Kanban.
- [ ] - Calendar.
- [ ] - List view.
- [ ] - Archive.
- [ ] - Restore.
- [ ] Distinguish personal To-Do items from executable AI tasks.
- [ ] Explicit delegation creates or reuses an executable task.
- [ ] Prevent duplicate task creation.

## Phase 74 — AI PROVIDER INTEGRATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use existing authorized 9router integration where compatible.
- [ ] Implement provider abstraction.
- [ ] Support customer BYOK configuration.
- [ ] Verify:
- [ ] - Authentication.
- [ ] - Model availability.
- [ ] - Tool calling.
- [ ] - Vision where required.
- [ ] - Streaming.
- [ ] - Error handling.
- [ ] - Rate limits.
- [ ] - Actual execution.
- [ ] Do not invent credentials.
- [ ] Do not assume provider compatibility without testing.

## Phase 75 — BACKGROUND EXECUTION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use persistent background workers.
- [ ] Actual AI jobs must continue when:
- [ ] - The browser closes.
- [ ] - The character walks.
- [ ] - The character drinks coffee.
- [ ] - The character visits a mall.
- [ ] - The character travels home.
- [ ] - The character is dragged.
- [ ] - The user issues RTS Stop.
- [ ] - The user changes floors.
- [ ] - The user changes camera mode.
- [ ] Only explicit authorized execution controls may pause or cancel actual jobs.
- [ ] Implement restart recovery and persistent deliverables.

## Phase 76 — DATABASE AND API

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Inspect existing Prisma models and Express routes.
- [ ] Reuse existing structures.
- [ ] Add compatible entities where necessary for:
- [ ] - World layout.
- [ ] - World districts.
- [ ] - World buildings.
- [ ] - Accessible locations.
- [ ] - Road graph.
- [ ] - Navigation regions.
- [ ] - Bus routes.
- [ ] - Employee residences.
- [ ] - Employee travel preferences.
- [ ] - Character calibration.
- [ ] - Furniture anchors.
- [ ] - Prop grips.
- [ ] - Animation metadata.
- [ ] - Private conversations.
- [ ] - World settings.
- [ ] - License entitlements.
- [ ] Use additive migrations.
- [ ] Expose authorized versioned REST endpoints.
- [ ] Suggested namespaces:
- [ ] - /api/v1/world
- [ ] - /api/v1/world/locations
- [ ] - /api/v1/world/layout
- [ ] - /api/v1/world/settings
- [ ] - /api/v1/world/routes
- [ ] - /api/v1/characters
- [ ] - /api/v1/developer
- [ ] - /api/v1/browser
- [ ] - /api/v1/data-entry
- [ ] - /api/v1/todos
- [ ] - /api/v1/licenses
- [ ] Validate all inputs.
- [ ] Document actual endpoints in OpenAPI.

## Phase 77 — REAL-TIME SYNCHRONIZATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use existing Socket.IO infrastructure.
- [ ] Synchronize meaningful events:
- [ ] - Actual task status.
- [ ] - Private messages.
- [ ] - Employee destinations.
- [ ] - Final positions.
- [ ] - Furniture occupancy.
- [ ] - World layout changes.
- [ ] - Employee arrival.
- [ ] - Employee departure.
- [ ] - Building entry.
- [ ] - Building exit.
- [ ] - Notifications.
- [ ] Keep high-frequency animation, decorative traffic, and pointer movement client-side.
- [ ] Implement reconnection recovery.

## Phase 78 — COMMERCIAL LICENSE SYSTEM

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Use one-time purchase licensing.
- [ ] Do not implement mandatory monthly subscriptions.
- [ ] Configurable proposed prices:
- [ ] - Starter: IDR 499,000.
- [ ] - Professional: IDR 1,499,000.
- [ ] - Ultimate: IDR 2,999,000.
- [ ] - Business: IDR 9,999,000.
- [ ] - Enterprise: IDR 25,000,000.
- [ ] Implement:
- [ ] - License activation.
- [ ] - Entitlements.
- [ ] - Organization management.
- [ ] - Company isolation.
- [ ] - License recovery.
- [ ] - Payment verification preparation.
- [ ] - Payment history.
- [ ] - Administrative audit logs.
- [ ] - BYOK.
- [ ] - Private deployment preparation.
- [ ] Enterprise licensing does not automatically include exclusive source code ownership.
- [ ] Separate hosting, API, third-party services, and support obligations.
- [ ] Do not activate live payments without approval.

## Phase 79 — SECURITY AND SANDBOX

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Implement and verify:
- [ ] - Authentication.
- [ ] - Authorization.
- [ ] - Organization isolation.
- [ ] - Role-based access.
- [ ] - Workspace isolation.
- [ ] - Browser session isolation.
- [ ] - Credential encryption.
- [ ] - Secret redaction.
- [ ] - Secure file uploads.
- [ ] - SSRF protection.
- [ ] - Path traversal protection.
- [ ] - Rate limiting.
- [ ] - Prompt injection resistance.
- [ ] - Audit logs.
- [ ] - Sandbox resource limits.
- [ ] Do not expose host Docker sockets, host credentials, production databases, or unrelated workspaces.
- [ ] Treat external documents, websites, and generated code as untrusted.

## Phase 80 — INFRASTRUCTURE AND DEPLOYMENT

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Preserve separate frontend, backend, and worker services.
- [ ] Prepare:
- [ ] - Docker Compose.
- [ ] - PostgreSQL.
- [ ] - Redis.
- [ ] - Nginx.
- [ ] - HTTPS.
- [ ] - Environment configuration.
- [ ] - Health checks.
- [ ] - Logging.
- [ ] - Monitoring.
- [ ] - Database migrations.
- [ ] - Backup.
- [ ] - Rollback.
- [ ] Do not interfere with existing Nexxus Data Entry services or 9router on the VPS.
- [ ] Measure actual resource requirements.
- [ ] Do not assume the current VPS can support unlimited coding and browser jobs.

## Phase 81 — BACKUP AND RECOVERY

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Back up:
- [ ] - Database.
- [ ] - Employee metadata.
- [ ] - Character assets.
- [ ] - Animation assets.
- [ ] - Furniture layouts.
- [ ] - City layouts.
- [ ] - Navigation data.
- [ ] - Calibration settings.
- [ ] - Project workspaces.
- [ ] - Deliverables.
- [ ] - Conversation history.
- [ ] Verify restoration in an isolated environment.
- [ ] Do not claim backup recovery works without a restore test.

## Phase 82 — GLB EXPORT AND ASSET OPTIMIZATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Export runtime-compatible GLB assets.
- [ ] Include:
- [ ] - Skinned meshes.
- [ ] - Required deform bones.
- [ ] - Finger bones.
- [ ] - Materials.
- [ ] - Textures.
- [ ] - Baked animations.
- [ ] Exclude unnecessary Rigify control objects.
- [ ] Bake Blender-only constraints.
- [ ] Verify actual Three.js compatibility.
- [ ] Optimize:
- [ ] - Character geometry.
- [ ] - Building geometry.
- [ ] - Vehicle geometry.
- [ ] - Textures.
- [ ] - Draw calls.
- [ ] - Skeleton updates.
- [ ] - IK calculations.
- [ ] - Monitor textures.
- [ ] Preserve visual quality for nearby objects.

## Phase 83 — LIVING WORLD ACCEPTANCE TEST

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Verify the city contains:
- [ ] - Grounded Nexxus HQ.
- [ ] - Complete HQ exterior.
- [ ] - Roads.
- [ ] - Sidewalks.
- [ ] - Intersections.
- [ ] - Moving cars.
- [ ] - Moving buses.
- [ ] - Traffic lights.
- [ ] - Pedestrians.
- [ ] - Residential buildings.
- [ ] - Apartments.
- [ ] - Supermarket.
- [ ] - Mall.
- [ ] - Bus station.
- [ ] - Parks.
- [ ] - Trees.
- [ ] - Restaurants.
- [ ] - Cafes.
- [ ] - Parking.
- [ ] Verify vehicles move naturally.
- [ ] Verify pedestrians use valid paths.
- [ ] Verify city labels remain readable.
- [ ] Verify the office is no longer isolated in empty space.

## Phase 84 — EMPLOYEE TRAVEL ACCEPTANCE TEST

- Status: Not verified / remaining.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Test representative employees traveling:
- [ ] - Workstation to office exit.
- [ ] - Office exit to sidewalk.
- [ ] - Sidewalk to supermarket.
- [ ] - Supermarket entrance to accessible interior.
- [ ] - Office to mall.
- [ ] - Office to park.
- [ ] - Office to bus stop.
- [ ] - Bus boarding.
- [ ] - Bus travel.
- [ ] - Bus disembarking.
- [ ] - Return to office.
- [ ] Verify:
- [ ] - Navigation.
- [ ] - Animation.
- [ ] - Collision.
- [ ] - Destination arrival.
- [ ] - Independent scheduling.
- [ ] - Safe interruption.
- [ ] - RTS movement.
- [ ] - Background AI execution continuity.
- [ ] Do not claim travel is functional if characters only teleport between locations.

## Phase 85 — CHARACTER AND FURNITURE ACCEPTANCE TEST

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Test all ten characters.
- [ ] Verify:
- [ ] - Original appearance.
- [ ] - Finger articulation where compatible.
- [ ] - Skin deformation.
- [ ] - Keyboard typing.
- [ ] - Mouse interaction.
- [ ] - Coffee cup grip.
- [ ] - Walking.
- [ ] - Foot placement.
- [ ] - Sitting.
- [ ] - Standing.
- [ ] - Character dragging.
- [ ] - RTS movement.
- [ ] Test every implemented furniture category.
- [ ] Capture:
- [ ] - Front view.
- [ ] - Side view.
- [ ] - Top view.
- [ ] - Isometric view.
- [ ] - Close-up hand alignment.
- [ ] - Close-up foot placement.
- [ ] - Complete interaction recordings where supported.
- [ ] Successful compilation alone is insufficient.

## Phase 86 — REAL AI ACCEPTANCE TEST

- Status: Not verified / remaining.
- Dependencies: 67, 69.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Execute an authorized actual OpenHands coding project.
- [ ] Build a small customer management application using:
- [ ] - Next.js.
- [ ] - Express.js.
- [ ] - Prisma.
- [ ] - PostgreSQL.
- [ ] - Authentication.
- [ ] - Customer CRUD.
- [ ] - Validation.
- [ ] - Tests.
- [ ] Verify actual source files, execution logs, tests, and deliverables.
- [ ] Execute an authorized Skyvern test against a local mock CRM.
- [ ] Use synthetic records.
- [ ] Verify field mapping, data entry, duplicates, errors, and stored records.
- [ ] If live providers are unavailable, report the blocker.
- [ ] Do not substitute mocked execution for live verification.

## Phase 87 — CROSS-SYSTEM ACCEPTANCE TEST

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Test:
- [ ] - Programmer working while character is moved.
- [ ] - Data Entry Specialist working while character visits a cafe.
- [ ] - Employee meeting while background jobs continue.
- [ ] - Browser closed while server jobs continue.
- [ ] - City navigation while office tasks remain active.
- [ ] - Build Mode changes while navigation updates.
- [ ] - Private chat while characters move.
- [ ] - To-Do delegation to actual AI execution.
- [ ] - Worker restart recovery.
- [ ] Verify persistent state after reopening the application.

## Phase 88 — PERFORMANCE ACCEPTANCE TEST

- Status: Partially implemented / acceptance pending.
- Dependencies: 64, 65, 66.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Measure actual:
- [ ] - FPS on available hardware.
- [ ] - Frame time.
- [ ] - Draw calls.
- [ ] - Triangle count.
- [ ] - CPU usage.
- [ ] - GPU usage where available.
- [ ] - Memory usage.
- [ ] - Asset loading time.
- [ ] - Navigation latency.
- [ ] - Traffic simulation cost.
- [ ] - Character animation cost.
- [ ] Test:
- [ ] - Office interior.
- [ ] - HQ exterior.
- [ ] - City overview.
- [ ] - Busy intersection.
- [ ] - Shopping mall.
- [ ] - Multiple characters.
- [ ] - Low graphics settings.
- [ ] - Medium graphics settings.
- [ ] - High graphics settings.
- [ ] Suggested targets on suitable hardware:
- [ ] - Low: stable playable performance.
- [ ] - Medium: approximately 30 FPS or better.
- [ ] - High: approximately 60 FPS where hardware permits.
- [ ] These are targets, not verified results.
- [ ] Record actual hardware specifications.

## Phase 89 — REGRESSION TESTING

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Run all existing and new:
- [ ] - Frontend tests.
- [ ] - Backend tests.
- [ ] - Integration tests.
- [ ] - End-to-end tests.
- [ ] - Typecheck.
- [ ] - Lint.
- [ ] - Production builds.
- [ ] - Rigging tests.
- [ ] - IK tests.
- [ ] - Navigation tests.
- [ ] - Traffic tests.
- [ ] - Occupancy tests.
- [ ] - Prop attachment tests.
- [ ] - World persistence tests.
- [ ] - License tests.
- [ ] - Security tests.
- [ ] - Worker recovery tests.
- [ ] - Backup restoration tests.
- [ ] Preserve all previously passing tests.
- [ ] Do not remove failing tests merely to obtain a passing result.

## Phase 90 — VISUAL EVIDENCE

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Capture actual screenshots at:
- [ ] - 1920 × 1080.
- [ ] - 1366 × 768.
- [ ] Capture:
- [ ] - Full city overview.
- [ ] - HQ exterior.
- [ ] - HQ interior.
- [ ] - Daytime city.
- [ ] - Nighttime city.
- [ ] - Residential district.
- [ ] - Mall.
- [ ] - Supermarket.
- [ ] - Bus station.
- [ ] - Traffic intersection.
- [ ] - City park.
- [ ] - Character walking outdoors.
- [ ] - Character entering buildings.
- [ ] - Employee commuting.
- [ ] - Workstation close-up.
- [ ] - Finger rigging close-up.
- [ ] - Coffee interaction.
- [ ] - Meeting room.
- [ ] - Billiards.
- [ ] - Prayer room.
- [ ] - Dining room.
- [ ] Capture short recordings of moving vehicles and character interactions where supported.
- [ ] Do not use generated concept images as implementation evidence.

## Phase 91 — DOCUMENTATION

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Create or update:
- [ ] - docs/PHASE_STATUS.md
- [ ] - docs/KNOWN_LIMITATIONS.md
- [ ] - docs/PRODUCTION_READINESS_AUDIT.md
- [ ] - docs/PRODUCTION_READINESS_REPORT.md
- [ ] - docs/RIGIFY_INTEGRATION.md
- [ ] - docs/FINGER_RIGGING_REPORT.md
- [ ] - docs/HAND_ANIMATION_LIBRARY.md
- [ ] - docs/FOOT_IK_SYSTEM.md
- [ ] - docs/CHARACTER_IK_SYSTEM.md
- [ ] - docs/FURNITURE_INTERACTION_SYSTEM.md
- [ ] - docs/PROP_ATTACHMENT_SYSTEM.md
- [ ] - docs/INTERACTION_CALIBRATION_EDITOR.md
- [ ] - docs/ANIMATION_PREVIEW_STUDIO.md
- [ ] - docs/AUTONOMOUS_BEHAVIOR_SYSTEM.md
- [ ] - docs/WORKSTATION_DISPLAY_SYSTEM.md
- [ ] - docs/PRIVATE_CHARACTER_CHAT.md
- [ ] - docs/RTS_CHARACTER_CONTROL.md
- [ ] - docs/WORLD_ARCHITECTURE.md
- [ ] - docs/CITY_MASTER_PLAN.md
- [ ] - docs/WORLD_ASSET_MANIFEST.md
- [ ] - docs/HQ_EXTERIOR.md
- [ ] - docs/TRAFFIC_SIMULATION.md
- [ ] - docs/PEDESTRIAN_SYSTEM.md
- [ ] - docs/PUBLIC_TRANSPORTATION.md
- [ ] - docs/EMPLOYEE_COMMUTING.md
- [ ] - docs/WORLD_NAVIGATION.md
- [ ] - docs/WORLD_BUILD_MODE.md
- [ ] - docs/DAY_NIGHT_WEATHER.md
- [ ] - docs/WORLD_STREAMING.md
- [ ] - docs/OPENHANDS_INTEGRATION.md
- [ ] - docs/SKYVERN_INTEGRATION.md
- [ ] - docs/MULTI_AGENT_SYSTEM.md
- [ ] - docs/TODO_LIST_IMPLEMENTATION.md
- [ ] - docs/COMMERCIAL_LICENSE_SYSTEM.md
- [ ] - docs/SECURITY_REPORT.md
- [ ] - docs/PERFORMANCE_REPORT.md
- [ ] - docs/VPS_DEPLOYMENT.md
- [ ] Store actual visual evidence under:
- [ ] docs/screenshots/living-world/
- [ ] docs/screenshots/furniture-interaction/
- [ ] docs/screenshots/finger-rigging/
- [ ] docs/screenshots/production-verification/

## Phase 92 — PRODUCTION READINESS SCORING

- Status: Partially implemented / acceptance pending.
- Dependencies: 83–90.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Evaluate separately:
- [ ] - Frontend.
- [ ] - Backend.
- [ ] - Database.
- [ ] - Character rigging.
- [ ] - Animation quality.
- [ ] - Furniture interactions.
- [ ] - Independent employee behavior.
- [ ] - Private chat.
- [ ] - RTS controls.
- [ ] - World environment.
- [ ] - Traffic.
- [ ] - Pedestrians.
- [ ] - Public transportation.
- [ ] - Employee travel.
- [ ] - OpenHands.
- [ ] - Skyvern.
- [ ] - Multi-agent execution.
- [ ] - Security.
- [ ] - Commercial licensing.
- [ ] - Payment readiness.
- [ ] - Deployment.
- [ ] - Backup recovery.
- [ ] - Performance.
- [ ] Use evidence-based weighted scoring.
- [ ] Report:
- [ ] - Initial verified readiness.
- [ ] - Current verified readiness.
- [ ] - Completed requirements.
- [ ] - Partially completed requirements.
- [ ] - Blocked requirements.
- [ ] - Remaining mandatory requirements.
- [ ] - Remaining optional enhancements.
- [ ] - Required owner decisions.
- [ ] Do not declare 100% production readiness without mandatory verification.

## Phase 93 — IMPLEMENTATION ORDER

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Stage A — Foundation:
- [ ] - Audit repository.
- [ ] - Preserve existing functionality.
- [ ] - Back up assets.
- [ ] - Establish production baseline.
- [ ] Stage B — Character quality:
- [ ] - Rigify pilot.
- [ ] - Finger rigging.
- [ ] - Foot IK.
- [ ] - Full body alignment.
- [ ] - Calibration Editor.
- [ ] - Prop system.
- [ ] - Remaining furniture interactions.
- [ ] Stage C — World foundation:
- [ ] - Terrain.
- [ ] - HQ exterior.
- [ ] - Road network.
- [ ] - Sidewalks.
- [ ] - Modular buildings.
- [ ] - Landscaping.
- [ ] - World camera.
- [ ] Stage D — Living city:
- [ ] - Traffic.
- [ ] - Vehicles.
- [ ] - Pedestrians.
- [ ] - Traffic lights.
- [ ] - Parking.
- [ ] - Bus station.
- [ ] - Public transportation.
- [ ] - Day and night.
- [ ] - Weather.
- [ ] Stage E — Accessible destinations:
- [ ] - Supermarket.
- [ ] - Mall.
- [ ] - Park.
- [ ] - Cafes.
- [ ] - Restaurants.
- [ ] - Selected residences.
- [ ] - Employee travel.
- [ ] Stage F — AI workplace:
- [ ] - OpenHands.
- [ ] - Skyvern.
- [ ] - Developer Workspace.
- [ ] - Browser Workspace.
- [ ] - Multi-agent execution.
- [ ] - To-Do delegation.
- [ ] - Private chat.
- [ ] - Live monitors.
- [ ] Stage G — Production:
- [ ] - Security.
- [ ] - Licensing.
- [ ] - Performance.
- [ ] - Backup recovery.
- [ ] - Regression tests.
- [ ] - Visual verification.
- [ ] - Deployment preparation.
- [ ] Do not allow optional city polish to block independently achievable core AI, security, and commercial requirements.
- [ ] Continue independent work when another stage is blocked.
- [ ] Maintain persistent checkpoints.

## Phase 94 — FINAL EXECUTION RULES

- Status: Partially implemented / acceptance pending.
- Dependencies: Stage prerequisites in Phase 93.
- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.
- Completed requirements: none certified at whole-phase level.
- Tests: baseline only unless explicitly recorded below.
- Visual verification: pending.
- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.
- Next: inspect evidence, implement remaining items, test and capture acceptance.

### Requirements (verbatim nonblank lines)

- [ ] Do not stop after planning.
- [ ] Implement, debug, test, optimize, visually verify, and document every independently achievable requirement.
- [ ] Do not rebuild the existing application.
- [ ] Do not reset the database.
- [ ] Do not remove working functionality.
- [ ] Do not replace original Meshy characters with placeholders.
- [ ] Do not change existing employee identities.
- [ ] Do not damage original assets.
- [ ] Do not revert working workstation and coffee interactions.
- [ ] Do not create a static city background.
- [ ] Do not leave the office floating in empty space.
- [ ] Do not make all vehicles move identically.
- [ ] Do not synchronize autonomous employees unnecessarily.
- [ ] Do not allow excessive meaningless walking.
- [ ] Do not teleport characters during ordinary visible travel.
- [ ] Do not fake actual AI work.
- [ ] Do not fake browser automation.
- [ ] Do not fake coding activity.
- [ ] Do not fake monitor content.
- [ ] Do not fake test results.
- [ ] Do not fake performance measurements.
- [ ] Do not assign arbitrary production percentages.
- [ ] Do not expose credentials.
- [ ] Do not execute untrusted code on the VPS host.
- [ ] Do not purchase paid assets or services without approval.
- [ ] Do not activate live payments without approval.
- [ ] Do not deploy to production without approval.
- [ ] The final result must be a living, interactive, commercially viable Nexxus world.
- [ ] Nexxus HQ must exist inside a believable city with moving traffic, public transportation, residential neighborhoods, shopping destinations, parks, pedestrians, and independently behaving AI employees.
- [ ] Every AI employee must remain capable of executing real authorized work regardless of their visual location or lifestyle activity.
- [ ] The final experience should feel like a combination of a polished life simulation game, a living city simulator, an RTS character control system, and a professional autonomous AI workplace.
- [ ] Preserve Nexxus's original identity throughout the implementation.


---

# Phases 95–117 (Group Chat, Commands, Attendance & Schedule)

Per-item status is tracked in PHASE_STATUS.md (phase rows) and the system docs; items are ticked only after acceptance review.


## Phase 95 — MASTER SPECIFICATION CONTINUATION

- [ ] Read the entire NEXXUS_MASTER_PROMPT.md file in the project root.
- [ ] Preserve and continue all previous 94 phases.
- [ ] Append the following requirements as additional phases without deleting or replacing the previous master specification.
- [ ] Prioritize fixing existing employee command execution and work schedule synchronization before adding optional visual enhancements.
- [ ] Do not rebuild the application or reset the database.

## Phase 96 — INVESTIGATE EXISTING BUGS

- [ ] The owner has reported the following problems:
- [ ] 1. Employees do not come to the office when instructed.
- [ ] 2. Changing company working hours does not update employee behavior.
- [ ] 3. Employees remain offline even after working hours are changed.
- [ ] 4. There is no dedicated company-wide group chat.
- [ ] Investigate the actual root causes.
- [ ] Inspect:
- [ ] Company settings.
- [ ] Work schedule database records.
- [ ] Employee availability.
- [ ] World clock.
- [ ] Timezone handling.
- [ ] Simulation clock.
- [ ] Employee state machine.
- [ ] AI Command parser.
- [ ] Command execution pipeline.
- [ ] Navigation system.
- [ ] Employee current locations.
- [ ] Background workers.
- [ ] Socket.IO synchronization.
- [ ] Frontend state management.
- [ ] Cached schedule values.
- [ ] Do not merely change status labels.
- [ ] Fix the underlying behavior and synchronization.

## Phase 97 — GROUP CHAT MODULE

- [ ] Add a dedicated Group Chat menu to the existing sidebar.
- [ ] Create a default company-wide group:
- [ ] Nexxus Company Group
- [ ] Members:
- [ ] CEO.
- [ ] Executive Assistant.
- [ ] Project Manager.
- [ ] Full Stack Programmer.
- [ ] UI/UX Designer.
- [ ] Data Entry Specialist.
- [ ] Researcher.
- [ ] QA Engineer.
- [ ] Interior Designer.
- [ ] Administrative Assistant.
- [ ] Use existing employee identities and actual character portraits.
- [ ] Support:
- [ ] Persistent messages.
- [ ] Group creation.
- [ ] Group editing.
- [ ] Department groups.
- [ ] Project groups.
- [ ] Member management.
- [ ] Replies.
- [ ] Mentions.
- [ ] @everyone.
- [ ] @employee.
- [ ] @role.
- [ ] Attachments.
- [ ] Message timestamps.
- [ ] Search.
- [ ] Unread messages.
- [ ] Notifications.
- [ ] Pinned messages.
- [ ] Conversation history.
- [ ] Command execution cards.
- [ ] Preserve existing private chat functionality.

## Phase 98 — DEFAULT COMPANY GROUPS

- [ ] Create configurable default groups:
- [ ] Nexxus Company Group.
- [ ] Management Team.
- [ ] Development Team.
- [ ] Data Entry Team.
- [ ] Design Team.
- [ ] Project Coordination.
- [ ] General Discussion.
- [ ] Allow the CEO to create custom groups.
- [ ] Do not create duplicate groups when restarting or reseeding the application.

## Phase 99 — NATURAL LANGUAGE GROUP COMMANDS

- [ ] Support Indonesian and English instructions.
- [ ] Examples:
- [ ] Semua karyawan datang ke kantor sekarang.
- [ ] @everyone masuk kantor.
- [ ] Semua kembali ke meja kerja masing-masing.
- [ ] Programmer dan UI/UX Designer masuk ruang meeting.
- [ ] Semua karyawan istirahat.
- [ ] Semua kembali bekerja.
- [ ] Natalie datang ke ruangan CEO.
- [ ] Arthur pergi ke ruang meeting.
- [ ] Everyone report to the office.
- [ ] All employees return to their workstations.
- [ ] Start the company meeting.
- [ ] Resume work.
- [ ] Convert supported commands into validated structured actions.
- [ ] Use deterministic command handlers for common movement and attendance commands.
- [ ] Use AI interpretation only when necessary.
- [ ] Do not require an expensive LLM request for every basic movement command.

## Phase 100 — ACTUAL COMMAND EXECUTION

- [ ] Group chat must not be limited to text responses.
- [ ] When the CEO issues a valid movement command:
- [ ] 1. Identify target employees.
- [ ] 2. Resolve the destination.
- [ ] 3. Validate employee and destination availability.
- [ ] 4. Create persistent command execution records.
- [ ] 5. Interrupt lower-priority autonomous activities safely.
- [ ] 6. Release occupied furniture where necessary.
- [ ] 7. Generate navigation paths.
- [ ] 8. Start actual character movement.
- [ ] 9. Track travel progress.
- [ ] 10. Verify destination arrival.
- [ ] 11. Update command execution status.
- [ ] 12. Report completion or failure.
- [ ] Do not mark a command completed merely because an AI employee replied.
- [ ] A command to come to the office is complete only when the employee actually arrives at the office.
- [ ] A command to return to a workstation is complete only when the employee reaches the assigned workstation.

## Phase 101 — COMMAND EXECUTION TRACKER

- [ ] Display actual per-employee command status:
- [ ] Pending.
- [ ] Accepted.
- [ ] Preparing.
- [ ] Navigating.
- [ ] In Transit.
- [ ] Arrived.
- [ ] Executing.
- [ ] Completed.
- [ ] Blocked.
- [ ] Failed.
- [ ] Cancelled.
- [ ] Provide:
- [ ] Command summary.
- [ ] Target employee count.
- [ ] Accepted count.
- [ ] Completed count.
- [ ] Failed count.
- [ ] Individual progress.
- [ ] Retry failed command.
- [ ] Cancel command.
- [ ] Focus camera on employee.
- [ ] View failure reason.
- [ ] Do not generate fake progress percentages.

## Phase 102 — CEO COMMAND PRIORITY

- [ ] Implement command priority rules.
- [ ] Priority order:
- [ ] 1. Safety and system recovery.
- [ ] 2. Explicit CEO movement commands.
- [ ] 3. Explicit CEO meeting commands.
- [ ] 4. Assigned work-related visual activities.
- [ ] 5. Scheduled attendance and commuting.
- [ ] 6. Scheduled breaks.
- [ ] 7. Ordinary autonomous lifestyle activities.
- [ ] A valid explicit CEO command must override ordinary autonomous activities.
- [ ] For example:
- [ ] If an employee is drinking coffee and the CEO commands the employee to attend a meeting, safely finish or interrupt the coffee interaction, release furniture occupancy, and navigate to the meeting room.
- [ ] If an employee is at home and the CEO commands attendance, initiate an authorized recall and travel to the office.
- [ ] Do not cancel actual background AI execution when overriding visual activities.

## Phase 103 — COMPANY WORK SCHEDULE

- [ ] Implement a complete Work Schedule settings page.
- [ ] Support:
- [ ] Company timezone.
- [ ] Working days.
- [ ] Working start time.
- [ ] Working end time.
- [ ] Lunch break.
- [ ] Optional additional breaks.
- [ ] Employee-specific schedules.
- [ ] Flexible working hours.
- [ ] Overnight shifts.
- [ ] Holidays.
- [ ] Overtime.
- [ ] Manual attendance override.
- [ ] Effective date.
- [ ] Schedule history.
- [ ] Use Asia/Jakarta as the configurable default timezone.
- [ ] Persist schedules in PostgreSQL.
- [ ] Do not hardcode working hours inside character animation components.

## Phase 104 — IMMEDIATE SCHEDULE SYNCHRONIZATION

- [ ] When the CEO changes and saves working hours:
- [ ] 1. Validate the new schedule.
- [ ] 2. Persist the schedule.
- [ ] 3. Invalidate outdated cached schedules.
- [ ] 4. Recalculate current employee attendance.
- [ ] 5. Recalculate current shift status.
- [ ] 6. Update scheduled worker jobs.
- [ ] 7. Broadcast the schedule change through Socket.IO.
- [ ] 8. Refresh affected frontend state.
- [ ] 9. Reevaluate autonomous character activities.
- [ ] 10. Apply appropriate movement and attendance transitions.
- [ ] Do not require a page refresh, server restart, or user logout.
- [ ] Apply schedule changes immediately unless the CEO explicitly selects a future effective date.
- [ ] If the current world time falls within the new working hours, eligible employees must transition into the appropriate working or commuting state.
- [ ] If the current time falls outside working hours, apply the configured off-duty behavior.
- [ ] Do not leave employees permanently offline because of stale schedule values.

## Phase 105 — UNIFIED WORLD CLOCK

- [ ] Create a consistent clock abstraction.
- [ ] Support:
- [ ] Real-time mode.
- [ ] Manual simulation time.
- [ ] Accelerated simulation time.
- [ ] Configurable timezone.
- [ ] Pause simulation.
- [ ] Resume simulation.
- [ ] All visual attendance and lifestyle scheduling must use the same authoritative world clock.
- [ ] Synchronize:
- [ ] Office clock.
- [ ] Employee attendance.
- [ ] Working hours.
- [ ] Break schedules.
- [ ] Commuting.
- [ ] City activities.
- [ ] Day and night.
- [ ] Store opening hours.
- [ ] Character availability.
- [ ] Do not mix browser-local time, server UTC, and simulation time without explicit conversion.
- [ ] Actual AI execution deadlines, security logs, and real-world timestamps must remain independent of accelerated simulation time.

## Phase 106 — SEPARATE EMPLOYEE STATES

- [ ] Do not represent all employee behavior using a single online/offline boolean.
- [ ] Maintain separate state categories.
- [ ] Attendance state:
- [ ] OFF_DUTY
- [ ] COMMUTING
- [ ] AT_OFFICE
- [ ] ON_BREAK
- [ ] OUTSIDE_OFFICE
- [ ] ON_LEAVE
- [ ] OVERTIME
- [ ] AI execution state:
- [ ] IDLE
- [ ] QUEUED
- [ ] PLANNING
- [ ] RUNNING
- [ ] WAITING_INPUT
- [ ] WAITING_APPROVAL
- [ ] PAUSED
- [ ] COMPLETED
- [ ] FAILED
- [ ] Visual character state:
- [ ] AT_HOME
- [ ] WALKING
- [ ] RUNNING
- [ ] SITTING
- [ ] TYPING
- [ ] WORKING
- [ ] MEETING
- [ ] EATING
- [ ] DRINKING
- [ ] RELAXING
- [ ] TRAVELLING
- [ ] INTERACTING
- [ ] Provider connectivity state:
- [ ] CONNECTED
- [ ] DISCONNECTED
- [ ] DEGRADED
- [ ] NOT_CONFIGURED
- [ ] An employee may be visually off duty while an actual AI task continues running.
- [ ] An employee may be physically present in the office while the AI provider is disconnected.
- [ ] Do not incorrectly label an employee offline solely because of visual working hours.

## Phase 107 — EMPLOYEE ATTENDANCE SYSTEM

- [ ] Implement persistent employee attendance.
- [ ] Support:
- [ ] Scheduled arrival.
- [ ] Check-in.
- [ ] Check-out.
- [ ] Late arrival.
- [ ] Early departure.
- [ ] Break start.
- [ ] Break end.
- [ ] Overtime.
- [ ] CEO recall.
- [ ] Attendance history.
- [ ] When working hours begin:
- [ ] Evaluate each employee independently.
- [ ] Initiate commuting if outside the office.
- [ ] Navigate to the office entrance.
- [ ] Enter the office.
- [ ] Check in.
- [ ] Navigate to the assigned workstation.
- [ ] Start the appropriate working animation.
- [ ] When working hours end:
- [ ] Finish or safely interrupt visual activities.
- [ ] Check out according to the configured policy.
- [ ] Leave the office or begin overtime if authorized.
- [ ] Do not synchronize every employee movement unnecessarily.
- [ ] Explicit CEO commands may intentionally recall all employees simultaneously.

## Phase 108 — EMPLOYEE RECALL SYSTEM

- [ ] Implement a company-wide Recall Employees command.
- [ ] Add buttons:
- [ ] Call Everyone to Office.
- [ ] Return Everyone to Workstations.
- [ ] Start Company Meeting.
- [ ] Start Working.
- [ ] End Working.
- [ ] Resume Autonomous Schedule.
- [ ] Support recall policies:
- [ ] Recall immediately.
- [ ] Recall during working hours.
- [ ] Recall with temporary overtime.
- [ ] Recall selected employees.
- [ ] When the CEO recalls employees outside normal working hours, apply the configured overtime or manual override policy.
- [ ] Do not silently ignore valid commands because an employee is off duty.
- [ ] If recall cannot be completed, display the actual reason.

## Phase 109 — COMMUTING AND NAVIGATION

- [ ] Integrate attendance with the Living World navigation system.
- [ ] Support:
- [ ] Home to office.
- [ ] Mall to office.
- [ ] Supermarket to office.
- [ ] Cafe to office.
- [ ] Bus station to office.
- [ ] Park to office.
- [ ] Office entrance to workstation.
- [ ] Workstation to meeting room.
- [ ] Use connected navigation regions and actual valid paths.
- [ ] Employees must not walk through walls, buildings, or vehicles.
- [ ] If a world location is not implemented or a route is unavailable, report the command as blocked rather than pretending the employee arrived.
- [ ] Provide automatic recovery for invalid navigation paths.

## Phase 110 — GROUP MEETING COMMANDS

- [ ] Allow the CEO to organize meetings from group chat.
- [ ] Example:
- [ ] @everyone meeting di ruang rapat sekarang.
- [ ] The system must:
- [ ] Identify participants.
- [ ] Resolve the meeting room.
- [ ] Check available seats.
- [ ] Reserve seating.
- [ ] Navigate participants.
- [ ] Seat employees.
- [ ] Notify the CEO when participants arrive.
- [ ] Start the meeting.
- [ ] Support actual multi-agent discussion.
- [ ] Record meeting summaries.
- [ ] Create assigned tasks where requested.
- [ ] Release participants after the meeting.
- [ ] Do not begin a physical meeting while all required participants are still absent unless the CEO explicitly allows it.

## Phase 111 — GROUP CHAT AI RESPONSE MANAGEMENT

- [ ] Prevent unnecessary AI responses and excessive token consumption.
- [ ] For ordinary announcements:
- [ ] Allow the Executive Assistant to acknowledge on behalf of the group.
- [ ] Use deterministic acknowledgements for basic movement commands.
- [ ] Show actual command execution status for each employee.
- [ ] For project discussions:
- [ ] Allow relevant employees to respond.
- [ ] Route questions according to employee expertise.
- [ ] Support structured multi-agent collaboration.
- [ ] Limit unnecessary repeated messages.
- [ ] Prevent infinite agent-to-agent conversation loops.
- [ ] Apply configurable token budgets.
- [ ] Do not make every employee generate an expensive LLM response for every announcement.
- [ ] Clearly distinguish automated acknowledgements from actual AI-generated responses.

## Phase 112 — CHAT AND CHARACTER INTEGRATION

- [ ] Connect group chat and private chat to actual characters.
- [ ] Support:
- [ ] Click employee portrait to focus camera.
- [ ] Click character to open private chat.
- [ ] Open group chat from office interface.
- [ ] Display short message bubbles above characters.
- [ ] Display speaking indicators.
- [ ] Display command destination.
- [ ] Display navigation status.
- [ ] Display employee attendance.
- [ ] Display actual AI task status.
- [ ] Use actual character portraits.
- [ ] Do not use initials when valid portraits are available.
- [ ] Allow the CEO to issue movement commands directly from chat.

## Phase 113 — WORK SCHEDULE DASHBOARD

- [ ] Display:
- [ ] Current world time.
- [ ] Company working hours.
- [ ] Current shift status.
- [ ] Employees at office.
- [ ] Employees commuting.
- [ ] Employees on break.
- [ ] Employees off duty.
- [ ] Employees working overtime.
- [ ] Actual running AI tasks.
- [ ] AI provider connectivity.
- [ ] Provide quick actions:
- [ ] Start Work Now.
- [ ] Call All Employees.
- [ ] Return to Workstations.
- [ ] Start Meeting.
- [ ] End Shift.
- [ ] Edit Schedule.
- [ ] Reset Manual Override.
- [ ] Display actual database and simulation state.
- [ ] Do not use static employee status values.

## Phase 114 — DATABASE AND API

- [ ] Inspect existing Prisma models before adding entities.
- [ ] Reuse compatible existing structures.
- [ ] Add persistent entities where required:
- [ ] ChatGroup.
- [ ] ChatGroupMember.
- [ ] GroupMessage.
- [ ] MessageMention.
- [ ] CommandExecution.
- [ ] EmployeeCommandExecution.
- [ ] CompanyWorkSchedule.
- [ ] EmployeeWorkSchedule.
- [ ] AttendanceRecord.
- [ ] AttendanceOverride.
- [ ] EmployeeShiftState.
- [ ] SimulationClockSettings.
- [ ] Use additive migrations.
- [ ] Preserve existing records.
- [ ] Implement authenticated and authorized endpoints under:
- [ ] /api/v1/chat/groups
- [ ] /api/v1/chat/groups/:id/messages
- [ ] /api/v1/commands
- [ ] /api/v1/commands/:id
- [ ] /api/v1/commands/:id/retry
- [ ] /api/v1/commands/:id/cancel
- [ ] /api/v1/company/work-schedule
- [ ] /api/v1/company/attendance
- [ ] /api/v1/company/recall
- [ ] /api/v1/employees/:id/schedule
- [ ] /api/v1/world/clock
- [ ] Adapt endpoint names to the existing architecture.
- [ ] Use input validation, organization isolation, authorization, idempotency, and audit logging.

## Phase 115 — REAL-TIME SYNCHRONIZATION

- [ ] Implement Socket.IO events for:
- [ ] group.message.created
- [ ] group.member.updated
- [ ] command.created
- [ ] command.accepted
- [ ] command.progress
- [ ] command.completed
- [ ] command.failed
- [ ] employee.attendance.updated
- [ ] employee.destination.updated
- [ ] employee.arrived
- [ ] employee.shift.updated
- [ ] company.schedule.updated
- [ ] world.clock.updated
- [ ] Ensure frontend state updates without refreshing.
- [ ] Recover authoritative state after reconnecting.
- [ ] Do not broadcast high-frequency character animation frames.

## Phase 116 — ACCEPTANCE TESTING

- [ ] Test Scenario A — Schedule change:
- [ ] Set current world time to 10:00.
- [ ] Set working hours to 13:00–17:00.
- [ ] Verify employees are appropriately off duty.
- [ ] Change working hours to 08:00–17:00.
- [ ] Save settings.
- [ ] Verify immediate schedule reevaluation.
- [ ] Verify eligible employees begin commuting or working.
- [ ] Verify no page refresh is required.
- [ ] Test Scenario B — Company recall:
- [ ] Place employees at different valid world locations.
- [ ] Send @everyone datang ke kantor sekarang.
- [ ] Verify command acceptance.
- [ ] Verify actual navigation.
- [ ] Verify individual arrival.
- [ ] Verify command completion only after actual arrival.
- [ ] Test Scenario C — Workstation command:
- [ ] Send semua kembali ke meja kerja.
- [ ] Verify each employee reaches the assigned workstation.
- [ ] Verify sitting alignment.
- [ ] Verify typing or appropriate work animation.
- [ ] Test Scenario D — Meeting:
- [ ] Send a company meeting command.
- [ ] Verify participants navigate to the meeting room.
- [ ] Verify chair reservations.
- [ ] Verify natural sitting.
- [ ] Verify actual attendance tracking.
- [ ] Test Scenario E — Background execution:
- [ ] Start an authorized actual AI task.
- [ ] Recall or move the employee.
- [ ] Verify actual AI execution continues.
- [ ] Verify visual state and execution state remain independent.
- [ ] Test Scenario F — Persistence:
- [ ] Reload the browser.
- [ ] Restart development services safely.
- [ ] Verify schedules, messages, command history, and attendance persist.
- [ ] Verify no duplicate commands or groups are created.
- [ ] Test timezone conversion, overnight shifts, holidays, manual clock changes, command conflicts, unavailable routes, provider disconnection, and failed navigation.

## Phase 117 — DOCUMENTATION

- [ ] Create or update:
- [ ] docs/GROUP_CHAT_SYSTEM.md
- [ ] docs/COMPANY_COMMAND_SYSTEM.md
- [ ] docs/WORK_SCHEDULE_SYSTEM.md
- [ ] docs/EMPLOYEE_ATTENDANCE_SYSTEM.md
- [ ] docs/EMPLOYEE_RECALL_SYSTEM.md
- [ ] docs/WORLD_CLOCK_SYSTEM.md
- [ ] docs/CHARACTER_STATE_MACHINE.md
- [ ] docs/MASTER_IMPLEMENTATION_CHECKLIST.md
- [ ] docs/PHASE_STATUS.md
- [ ] docs/KNOWN_LIMITATIONS.md
- [ ] docs/PRODUCTION_READINESS_REPORT.md
- [ ] Document actual root causes, implementation changes, tests, screenshots, and remaining blockers.
- [ ] Append phases 95–117 to NEXXUS_MASTER_PROMPT.md.
- [ ] Preserve all previous phases.
- [ ] ## FINAL EXECUTION RULES
- [ ] Prioritize fixing employee attendance, schedule synchronization, and actual command execution.
- [ ] Do not stop after planning.
- [ ] Do not implement chat as a decorative interface.
- [ ] Do not fake employee responses or command completion.
- [ ] Do not leave employees offline because of stale schedule settings.
- [ ] Do not ignore valid CEO movement commands.
- [ ] Do not teleport employees to conceal navigation problems.
- [ ] Do not interrupt actual background AI tasks because of visual attendance changes.
- [ ] Do not reset the database.
- [ ] Do not remove existing functionality.
- [ ] Do not deploy to production without approval.
- [ ] Implement, debug, test, visually verify, and document all independently achievable requirements.
- [ ] Continue all unfinished requirements from the original master specification after completing these priority fixes.
