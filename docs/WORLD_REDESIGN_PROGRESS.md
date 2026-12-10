# Nexxus Office — 3D World Redesign: Progress

Living document for the "Complete 3D World Redesign" brief. Every phase lists what was built, how it was verified,
and what is still open. Numbers are measured, not targets; anything not verified is marked as such.

## Phase 0 — Audit (2026-12-09)

**Tooling**
- Blender: **not available** in this environment (no CLI in WSL; the Blender MCP bridge reports "Could not connect
  to Blender at localhost:9876"). All new geometry is therefore procedural Three.js, built in code, and asset
  processing uses `@gltf-transform` + `meshoptimizer` + `sharp` (already in `tools/assets/optimize`). No Blender
  operation is claimed anywhere in this redesign.
- Screenshots: `tools/screenshots/world-shots.mjs <outDir> [graphics]`, fixed camera poses (01–08 identical to the
  baseline; 09–12 added with the redesign). Headless Chromium uses SwiftShader: **FPS from these runs is not
  meaningful**; draw calls and triangle counts are exact.

**Baseline (before), graphics = medium, L3 active at the end of the run**
| Metric | Value |
|---|---|
| Draw calls | 892 |
| Triangles | 1,484,077 |
| Geometries / textures | 568 / 399 |

**World state before the redesign**
- `District.tsx`: 8 untextured box buildings, 32 sphere trees on an ellipse, box cars (≈10 meshes each, one draw call
  per mesh) on two concentric ring lanes; no junctions, signals, sidewalks furniture, pedestrians or exterior.
- The office renders only the active floor; there was **no building exterior** (no facade, roof, entrance, plaza).
- Interior: 4 floors (L1–L3 28 × 18 m, L4 24 × 16 m, 3.6 m storey), 79 catalogued GLB furniture assets, 9–10
  rigged employee characters (Mixamo 24-bone → VRM humanoid names) with two-bone arm IK.

**Owner-supplied transport assets** (`web/public/models/characters/asset3dtransportation/`, kept untouched)
| Source | Triangles | Textures | Notes |
|---|---|---|---|
| Modern Electric SUV | 1,644,290 | none | single mesh, no separate wheels |
| Electric Cargo Truck | 1,631,320 | none | single mesh |
| Modern Luxury Bus (generate) | ~980k | none | superseded by the textured remesh below |
| Modern Luxury Bus (texture remesh) | 29,580 | 3 × 4096² PNG (~35 MB) | used |
| Futuristic Monorail Train | 670,904 | none | single mesh |

Because wheels are not separate meshes, **wheel rotation is not possible** with these sources.

## Phase 1 — Shared pipeline and standards

- **Scale**: 1 unit = 1 m; storey 3.6 m (office) / 3.3 m (city); lanes 3.5 m; sidewalks 3 m; curbs 0.15 m.
- **Vehicle pipeline** `tools/assets/optimize/vehicles.mjs` → `web/public/models/vehicles/*.glb` + `vehicles.json`:
  weld → meshopt simplify → bake orientation (+Z forward), floor at y = 0, centred, real length → stylised vertex
  colours for the untextured sculpts (white paint tinted per instance, dark glass band, dark tyres) → bus textures
  downscaled to 1024² WebP → meshopt compression.

  | Output | Triangles | Size | Length |
  |---|---|---|---|
  | suv.glb | 9,000 | 65 KB | 4.7 m |
  | cargo-truck.glb | 9,000 | 64 KB | 6.6 m |
  | bus.glb (textured) | 29,580 | 767 KB | 11.5 m |
  | monorail.glb | 9,000 | 62 KB | 16 m / car |

  The vertex-colour glass/tyre bands are height heuristics, not hand-painted UV textures: they read well at city
  distance but are coarse in close-ups.
- **Batching standard**: static city parts are accumulated into vertex-coloured `GeoBuilder` meshes (one draw call
  per material); repeated dynamic things (trees, vehicles, pedestrians, signal lamps) are `InstancedMesh`es.
- **Brand**: `tools/assets/optimize/brand.mjs` generates logo/mark/favicons from the owner's logo file; UI wired via
  `components/ui/brand.tsx`. *Pending the logo file being saved into the repo* (it was only pasted into chat).

## Phase 3 — Office exterior (`three/world/HQExterior.tsx`)

- Floor shells generated from the real `Floor` footprints/elevations, relative to the active floor:
  floors below → curtain-wall shells; floors above + roof → shown only in the zoomed-out overview
  (ortho zoom < 11 / free camera > 95 m) so interiors stay visible while working.
- Curtain wall: navy mullions, teal glass, navy spandrel with a gold line (logo palette); warm lit glass at night.
- Roof: parapet with gold cap, plant units, lift overrun, solar panels, "NEXXUS OFFICE" crown signs (glow at night).
- Entrance on the −z facade at the reception: canopy with gold trim and sign fascia, columns, glass doors, mat.
- Grounds: entrance plaza with paving bands, planters with trees, benches, bins, bollards, flags; car park with
  stall markings, driveway and parked cars; lawns with trees on both sides.

### Modern exterior pass (2026-12-10, geometry in `three/world/hqGeometry.ts`)

- Vertical timber-tone fins (8 cm × 42 cm) on every 1.5 m mullion of every storey, running through the slab
  lines; merged into the existing shell mesh (no extra draw calls).
- Double-height glass lobby replaces the canopy: 10 × 4 m, frameless glass with slim graphite mullions,
  revolving door (wings turn slowly), navy sign band with the "NEXXUS OFFICE" sign, cantilevered roof plate with
  gold edge, stone floor, feature tree in a planter and a bench. Fins are omitted behind it on L1–L2.
  The upper half is shown only in the overview or when the lobby is entirely below the viewed floor, so it
  never covers an interior being worked on. Warm interior glow at night.
- Rooftop garden on the west part of the roof (plant zone kept on the east: lift overrun, AC units, two rows of
  solar panels): planted timber beds with trees and shrubs, timber deck, lawn with loungers, pergola lounge with
  sofas, table and string lights, bollard lights along the deck. Lights glow at night. Layout adapts to the top
  floor's footprint (tested for 16×12 to 40×24).

## Phase 4 — City (`three/world/cityPlan.ts`, `cityGeometry.ts`, `City.tsx`)

- Seeded, deterministic plan: 4 × 4 road grid (16 signalised junctions) around the HQ block, 48 surrounding blocks.
  Lots are ~14–21 m. Neighbours of the HQ are 2–6 storeys (so the HQ stays the landmark and street cameras clear
  the roofs); 6–11-storey glass towers stand on the outer ring as the skyline. The lot generator yields 121 buildings (42 punched-window, 28 ribbon, 25 glass, 26 shophouses; 7 with gable roofs) in four facade styles (glass curtain wall, ribbon windows, punched windows,
  shophouses with storefronts and awnings), flat roofs with rooftop plant or gable roofs, plus parks.
- Streetscape: sidewalks with paving joints, dashed lane lines, zebra crossings, stop lines on the approach side,
  144 street lamps (heads glow at night), 151 trees (round and conifer variants, tinted), bus stops, benches.
- Distant skyline silhouettes beyond the grid and a countryside ground plane.

## Phase 5 — Transportation and pedestrians (`three/world/cityTraffic.ts`)

- One lane per direction, **left-hand traffic** (Jakarta). Lanes run stop line to stop line; each junction approach
  has straight / near-turn / far-turn pieces (quadratic Bézier turns, arc-length parameterised).
- Signals per junction: green 14 s → yellow 3 s → all-red 2 s per axis, offsets staggered for a mild green wave.
- Rules: car following with a hard 2 m minimum gap, acceleration/braking limits, yellow dilemma-zone handling,
  junction-box conflict checks (cross traffic, far turns yield to oncoming traffic), no entry without room on the
  exit lane (prevents gridlock), spawn at map edges and despawn on exit.
- Vehicle mix: SUVs (74 %), cargo trucks (16 %), buses (10 %), per-instance paint colours; elevated monorail loop
  with two 2-car trains; ambient pedestrians loop the block sidewalks (stylised instanced figures — **not** the
  employee characters, and they do not cross streets).
- Population by graphics preset: vehicles 14 / 24 / 34 (low / medium / high+ultra), pedestrians 24 / 48 / 80.
- Tests: `web/src/__tests__/city-world.test.ts` — determinism, no building on roads/sidewalks/other buildings,
  closed loops, continuous lane joins, left-hand lanes, signal exclusivity, and a 10-simulated-minute run asserting
  ≥ 2 m same-lane clearance, zero red-light entries, zero perpendicular conflicts inside junction boxes, vehicles
  exiting and respawning, and sustained flow. Measured in that run: 307 spawned / 278 exited, mean speed 4.0 m/s
  including signal waits.

### Vehicle lights (2026-12-10, `cityTraffic.ts` turnSignal / createBrakeTracker, `City.tsx` Traffic)

- **Lamps:** headlights, tail lights and turn indicators are placed from each vehicle model's bounding box (models
  drive along +Z, right = −X). All lamps across all vehicles are one instanced mesh, and the night road pools under
  the headlights are another, so 2 draw calls in total.
- **Headlights:** bright at night with an additive light pool on the road ahead; dim lens colour by day.
- **Brake lights:** on when decelerating faster than 0.8 m/s² or standing at a light, held 0.5 s so they don't flicker.
- **Indicators:** blink at 1.5 Hz on the side of the turn, from 30 m before the junction through the turn. The side
  comes from the turn's approach and exit directions.
- Tests: `vehicle-signals.test.ts` (4). The turn side is checked against the geometry for every turn piece. The brake
  tracker is checked step by step and against a live 20 s simulation.
- Browser: 60 lamps and 14 road pools at night; 56 lamps and 0 pools by day; no shader errors.

### Pedestrians use the zebra crossings (2026-12-10, `three/world/crossings.ts`)

- Every junction arm whose two kerbs sit on block sidewalk loops gets a crossing. About 45% of walkers reaching a
  crossing take it: they walk to the kerb, wait, cross the road at road level, and carry on around the neighbouring
  block. The others keep walking around their own block.
- A walker steps onto the zebra only when that road's vehicle light is red with enough red time left to get across
  (+1 s), and no vehicle in the junction box is heading into that arm.
- While someone is on a zebra, vehicles don't commit to turning into that arm (`TrafficSim.crosswalks`, checked in the
  admission step). Traffic and pedestrians now share one simulation.
- Tests: `crossings.test.ts` (5): geometry, loop-seam detection, red countdown, crossing never allowed on
  green/yellow, and over 60 s with every zebra occupied no vehicle turns into an occupied arm.
- Browser (medium preset, about 1 fps headless): walkers waited, then crossed with position logged every 5 s. Zebra
  occupancy was released when they reached the far kerb. No page errors.

### HQ car park manoeuvres (2026-12-10, `three/world/parking.ts`, `City.tsx` ParkedCars)

- Every 20–45 s of simulated time one car leaves or arrives. Occupancy is kept between about 35% and 85%.
- **Leaving:** the car reverses out in an arc (with a short stop before changing direction), drives along the aisle and
  down the driveway, and waits at the kerb until the near lane is clear (nothing from 30 m behind to 8 m ahead). Then
  it pulls out and joins the traffic simulation as a normal vehicle, keeping its paint colour.
- **Arriving:** an SUV on the near lane before the driveway (with no car close behind it) is taken out of traffic. It
  slows, turns into the driveway, drives along the aisle and parks nose-in like the others.
- Stalls too close to the driveway for these fixed paths stay static.
- Tests: `parking.test.ts` (4): lot geometry; every departure and arrival path is continuous with no heading snaps;
  paths start and end at the parked pose, on the lane, and at road level after the kerb ramp.
- Browser (low preset): one full departure (reverse → aisle → driveway → hand-off into traffic) and one full arrival
  (lane → stall #10) were logged step by step. No page errors.

## Phase 6 — Characters: finger rigs, new roster, daily outfits (2026-12-09)

**Blender is now connected** (5.2.1 via the MCP addon; addon protocol 16, current 19 — `look` fails, so checks are
rendered with bpy to the Windows temp folder and inspected). Meshy runs on the owner's API key.

- **Finger rig** (`tools/assets/optimize/finger-rig.mjs`): every employee GLB had 24 body joints and **no finger
  joints**, so the typing/writing finger keys in `clips.ts` did nothing. The script adds 15 joints per hand (thumb +
  index/middle/ring/pinky × 3, Mixamo names → VRM finger bones in `vrm.ts`) and procedural skin weights
  (anatomical segmentation: knuckle line at 52 % of hand length, thumb = forward-protruding group, four fingers by
  1-D k-means across the palm; linear blends around each joint). First version (mesh-island detection) curled the
  palm on decimated meshes — replaced. Verified in Blender: 30° curls bend fingers at knuckles and joints separately,
  no tearing (programmer, researcher, hijab-blazer). Originals kept in `<role>/original/`.
- **Reception seat bug** (`anchors.ts`): desks were assumed to have their chair on local +Z; the reception counter's
  work point is on −Z, so the receptionist sat on the visitor side without a chair. Anchors now follow the asset's
  `work` point, use the height of the surface the computer stands on, and move towards a chair on the work side.
  Verified by screenshot + unit test.
- **New roster** (Meshy text-to-3D T-pose → decimate 40 k tris in Blender → Meshy auto-rig → `character.mjs`
  (bone names normalised: newer Meshy rigs use Spine02/Spine01/Spine/neck) → finger rig): `hijab-blazer`,
  `hijab-tunic` (women with hijab), `sweater-woman` (woman without hijab), `batik-man`, `hoodie-man`, `polo-man`.
- **Daily outfits**: Meshy retexture with `enable_original_uv` on the same mesh → `outfit.mjs` keeps the original
  head (whole head for characters without hijab, face only for hijab characters so the hijab colour changes) and
  writes `<slug>/outfits/<id>.webp`. 48 outfits: 3 per character (16 characters). The office picks one per employee
  per day (`outfits.ts`: `(hash(employeeId) + day) mod (outfits+1)`, company timezone) and swaps only the base
  colour texture. A mask-channel bug (sharp blur returned 3 channels) initially let hair/beards change; fixed and
  verified numerically (in-mask difference ≈ 5) and visually.
- **Hire UI**: Employees → *Add employee* (name, role, character with live preview, desk auto/pick/none, skills,
  personality, accent). API: `GET /employees/roles`, `GET /employees/free-desks`, `POST /employees` accepts
  `modelUrl` + `workstation` (tests: `api/tests/hire.test.ts`, 4/4).
- **Meshy credits used**: 738 → 43 (6 characters × 35, one rig redone after an export included a stray mesh (5),
  48 retextures × 10). The original 14-outfits-per-employee idea would need ~2,080 credits; 4 outfits each fit.

### Character animation pass (2026-12-10)

- **Social head look** (`Character.tsx`, `behaviour.ts` glanceTarget): while chatting, a character turns its head
  towards its partner. This matters most when seated, because the body keeps facing the desk. While walking or
  standing free, a character glances for about 1.8 s out of every 6 s at the nearest colleague within 3 m in front
  (within about 70° of its heading). The turn is capped at 35°, blends in and out (weight 0 → 1 at 4/s), and never
  overrides the monitor or machine look of a routine. Tests: 2 new in `npc-behaviour.test.ts`. Browser: L4 renders
  normally, no errors.
- **Doorways:** `open_door` in `clips.ts` was "not implemented". Doorways now have automatic sliding doors (see
  Environment animation), so characters walk straight through. The manual `door_open` push clip stays available.
  `docs/KNOWN_LIMITATIONS.md` updated.
- **Still not possible:** eye blinks and mouth movement only work on VRM characters. The Meshy/Mixamo GLBs have no
  blend shapes, so they keep a neutral face.
- **Locomotion** (`behaviour.ts`: `desiredWalkSpeed`, `accelerate`, `strideRate`):
  - Characters accelerate from a stop at 3 m/s² instead of starting at full pace.
  - They slow down while the heading still has to swing towards the next waypoint (to 40–55 %), and ease off over the last metre (braking at 4 m/s²).
  - The walk/run clip's playback rate follows the ground speed (0.45–1.15×), so the stride matches and feet slide less.
- **Giving way** (`inTheWay`, `giveWay`):
  - Someone counts as in the way if they are within 1.1 m ahead, within about 55° of the heading and within 0.6 m of the walking line.
  - Both characters step aside at 0.35 m/s, only onto free nav-grid cells: away from the other's side, or to the left when head-on (the Indonesian keep-left habit). The one with the higher id also slows down, so the two never stall face to face.
  - After a 2.5 s stand-off (for example, someone standing still in a corridor) the character walks on.
  - Paths are still not re-planned.
- **Turning on the spot:** a standing character that has to turn more than about 40° steps round with the looping `turn_step` clip instead of spinning on fixed feet. This applies when arriving, or when a chat starts.
- **Fidgets:** a character idling or waiting without a routine plays a one-shot `idle_shift`, `idle_look`, `idle_watch` or `idle_stretch` every 8–16 s. The interval is seeded per character so a crowd doesn't move in sync.
- **Desk stretch:** at a desk, about 12 % of the next micro-activities are a seated `sit_stretch` (arms overhead, lean back, back to the keyboard). It never happens while real task output is streaming. The monitor look is released during the stretch.
- **Diagnostics:** each character group exposes `userData.motion` (phase, speed, turning, fidget, yieldT) and `userData.clip`.
- **Stopping and re-planning:**
  - A walker always yields to someone standing still. It stops 0.5 m short and plays idle (no treading on the spot), using the `liveWalking` set in `presence.ts`.
  - After 1.2 s it re-plans with the cells within 0.25 m of that person blocked, if the detour is at most 2× the route plus 4 m.
  - Where the grid has no detour (1.5 m corridors), it squeezes past through two waypoints beside them (`bypassPoints`, 0.55 → 0.42 m clearance, only on walkable cells) and rejoins its route.
- **Elevator landing doors** (`scenes/ElevatorDoors.tsx`):
  - `elevator.glb` is one mesh with painted-on doors. Two brushed-steel leaves with a dark meeting seam are drawn just in front of the door face, with a lit cab behind them.
  - The door face was measured from the GLB and checked against world bounds in the browser. The first version sat inside the GLB's steel face and was invisible; it was moved forward.
  - The leaves part when a character is on the landing (arrivals appear there, departures walk there), stay open 1.6 s after it clears, then close.
  - Each lift's group is `elevator-door`, with `userData.open` for diagnostics.
- **Spring bones:** not applicable to the current cast. Every employee uses its own Meshy GLB, which has no hair or skirt bones. Only the base VRM fallback has spring bones, and those are still not simulated on clones.
- **Tests:** `locomotion.test.ts` (11).
- **Browser checks (headless, L4):**
  - Motion log (`userData.motion`):
    - Speed rose 0.30 → 1.15 → 1.25 m/s after standing up.
    - Speed dropped to 0.85 m/s on a corner.
    - A follower slowed to about 0.96 m/s and stepped aside behind a colleague (min gap 1.65 m).
    - On arrival the character played `turn_step` until it faced the target, then idle.
    - Fidgets fired after about 8–16 s (`idle_shift`, `idle_stretch`).
  - Corridor test (L4): Raka walked east through the spot where Nadia stood still.
    - In the first run he walked through her. Two fixes followed: always yield to people standing still, and the bypass.
    - After the fixes he slowed (1.25 → 0.43 m/s), waited about 0.8–1.2 s, re-planned and passed her about 0.42–0.46 m to the side.
  - Lift test: the doors opened to 1.0 as a character walked to the landing and closed again (0.02) after it left. Closed and open screenshots show the steel leaves and the lit cab.
  - Every new clip was also checked on the employee preview stage. `idle_watch` first raised the hand to the face; that was fixed (elbow down at the side, forearm in front of the chest), and the clip was re-checked.

## Phase 2 — Interior: classic furniture replaced with modern pieces (2026-12-10)

The owner asked for modern (not classic) furniture. Nine Poly Haven pieces with classic styling were rebuilt as
original procedural models in `tools/assets/blender/build_custom.py` (headless Blender 5.2), **keeping their asset ids**
so every saved layout keeps working (42 placed objects): `sofa-classic` → fabric 2-seat sofa, `sofa-modern` → low teal
sofa, `sofa-lounge` → charcoal modular 3-seat, `ottoman` → mustard block ottoman, `armchair-classic` → oak lounge
armchair, `chair-dining` → upholstered sage dining chair, `table-dining-round` → oak top on black pedestal,
`bar-stool` → counter stool with footrest ring, `books-encyclopedia` → contemporary book set. Seat heights kept
(0.45 m sofas, 0.76 m stool); seat points in `metadata.json` moved to the new cushion centres; the ids were removed
from `assets.json` (Poly Haven sources) so re-processing cannot bring the classic models back.
Published with `publish.mjs`; catalog synced to the **local** database (`scripts/sync-assets.ts` with a local
`DATABASE_URL` — the npm script loads `api/.env`, which points at production). Verified by screenshots of the lounge,
pantry, coffee bar. **Production needs the same sync after deploy**, and browsers may cache the old GLBs (same URLs).

**Second pass — remaining vintage pieces (2026-12-10).** Four more Poly Haven pieces with vintage styling were
rebuilt the same way (ids kept): `armchair-midcentury` → boucle tub lounge chair, `table-side` → round side table,
`table-coffee-marble` → stone-top coffee table (plain stone material; the scanned marble read as tiles),
`coffee-cart` → coffee station cart (its interaction point is kept, so the coffee routine still works). Removed from
`assets.json` (19 Poly Haven ids remain); the original sources stay in git history and `tools/assets/source/polyhaven`.
Local catalog synced; production sync still pending approval.

### L4 departments: Developers + Design (2026-12-10, `api/scripts/add-departments.ts`)

The owner asked for two departments from their skill cards: **Developers** ("Ship code faster, from scaffold to QA") and
**Design** ("UI that never looks templated"), six AI employees each, with varied characters (models may repeat, but
not too often).

- **Layout (L4, additive):** Developers Hub (6 workstations), Design Studio (6 workstations), elevator core (same x as
  the shaft below), Dev Pantry (coffee cart + seating) and Sprint Room (meeting table, presentation screen, lounge).
  The existing L4 room ("New room") is left as is; the script aborts instead of overlapping it. Written as one new
  layout version, so it can be rolled back from Company → Layout history.
- **People:** each card is one employee. They use existing role keys (programmer, researcher, qa, designer) so they get
  that role's real tools; the card's specialty is in personality, instructions and skills. The instructions only
  promise what those tools can do: no internet, browser or GIF/PNG rendering. They tell the agent to say so instead
  of claiming a result.

  | Developers | Role | Model | Design | Role | Model |
  |---|---|---|---|---|---|
  | Raka Pratama: Superpowers | programmer | hoodie-man | Alya Rahmawati: frontend-design | programmer | ui-ux-designer |
  | Nadia Kusuma: Context7 | researcher | sweater-woman | Fajar Nugroho: web-artifacts | programmer | batik-man |
  | Bima Santoso: MCP Builder | programmer | polo-man | Citra Lestari: canvas-design | designer | hijab-blazer |
  | Laras Wibowo: Skill Creator | programmer | hijab-tunic | Kevin Tan: algorithmic-art | programmer | programmer |
  | Dimas Hakim: Webapp Testing | qa | qa-engineer | Sarah Wijaya: ui-ux-pro-max | designer | interior-designer |
  | Putri Anjani: Claude-Mem | researcher | researcher | Yoga Prasetyo: slack-gif | designer | administrative-assistant |

  The five Meshy models with no owner yet are used once each. Seven role models are used a second time; their
  daily outfits rotate per employee, so the two wearers usually look different. No model is used more than twice.
  The CEO model is not used, because it is the owner's avatar.
- **Groups:** "Developers" and "Design" department chats (keys `dept-developers`, `dept-design`). The 12 new
  employees are also added to the company-wide and General groups.
- **Idempotent:** re-running prints "already present / left unchanged". There is deliberately no npm script, because
  the npm scripts load `api/.env` (production). Run it locally with a local `DATABASE_URL`:
  `npx tsx scripts/add-departments.ts [--dry-run]`.
- **Status:** applied to the **local** database only. Production needs the owner's approval, and also needs the asset
  sync above (the plan uses the new coffee cart).

## Phase 2 — Per-room interior pass (2026-12-10, `api/scripts/add-room-decor.ts`)

An audit of every furnished room checked for three things: a plant, a light source and something on the walls. 17 rooms on L1–L4 were missing at least one. `add-room-decor.ts` fills those gaps.

- **Placement comes from the live layout. Nothing is hand-placed.**
  - Floor items (a large or medium plant, `lamp-floor`) go in the most open corner, or at a point along a wall, and must stay:
    - inside the room;
    - 0.15 m from every floor-standing object (0.25 m from chairs);
    - outside a 1.4 m door-approach zone on both sides of every door.
  - Wall items (`art-abstract-*`, `frame-picture-*`, `clock-wall` at the asset's `mountHeight`) go only on **solid** walls, using the same solid/glass rules as `systems/walls.ts`. Each one must be:
    - clear of door openings (with 0.35 m spare);
    - clear of other wall items;
    - clear of anything tall standing against that wall.
- **Rules per room kind:**
  - Server rooms get nothing (no plants or lamps beside racks).
  - Cores and restrooms get no lamp.
  - Cores and the prayer room get a wall clock instead of art.
  - Glass-walled rooms and the terrace get no wall decor, because there is no wall to hang it on. The audit still lists L2 Collaborative Workspace, L3 Coffee Bar (wall decor), L3 Executive Terrace and L2 Server Room on purpose.
- **Safety:**
  - Additive and idempotent: each object is keyed `decor-l<level>-<room>-<role>`, and a role is filled only while the room still has nothing in that category.
  - Rooms with no furniture are skipped (for example, the L4 "New room" still under construction in Build Mode).
  - Written as one new layout version.
- **Local run:** 21 objects added. The re-run added nothing. Screenshots of the L1 core, prayer room, restroom and coffee bar, L1 Data Entry, L4 core and pantry, and L3 coffee bar were checked by eye: no item in a doorway, a walkway or a glass wall.
- **Not run on production.** It needs approval, like `add-departments.ts`: `DATABASE_URL=<prod> npx tsx scripts/add-room-decor.ts --dry-run`, then without `--dry-run`.

## Phase 7 — NPC routines and agent-state sync (2026-12-10, `three/characters/behaviour.ts`)

Already present before this pass (kept unchanged): the server-side daily-life simulation (`api/src/simulation`:
arrive → desk → coffee → team sync → prayer (opt-in) → lunch → billiards / lounge → wrap up → off duty, built from
the company schedule, `simulated: true`, real work always wins) and the client state machine (stand up → A* walk →
align → sit down → activity, desk typing/mouse IK, coffee machine routine).

Added:
- **Floor changes are walked both ways.** A character whose target moves to another floor walks to the elevator,
  and one going home from L1 walks out through the entrance; only then is it removed. Arrivals from home enter
  through the L1 entrance (other arrivals still come out of the elevator). Labels: "Going to L2", "Heading home".
- **Work micro-activities follow real agent signals** (Socket.IO `task:progress` / `task:started`): while output
  streams the character mostly types; while the model is processing with no output yet it mostly reads the monitor
  or thinks. Simulated desk time keeps the old mix. Nothing is invented: these only reshape an existing WORKING state.
- **Outcome indication** from real `task:completed` / `task:failed` events: a "✓ done" chip for 8 s; after a
  failure a "task failed" chip with the error as tooltip, a faint red ring under the character and more
  thinking/monitor time for 90 s (cleared when the next task starts).
- **Shared-break conversations:** employees on the same kind of break near each other (coffee point, lounge seats;
  ≤ 3.2 m, one partner each) take turns talking (standing: talking / listening and turning to face each other once
  they hold their cup; seated: gesturing / leaning back). Not applied during real work or CEO-directed moves.
- **Fix (pre-existing, dev only):** characters that were already settled when the page loaded could stay in T-pose,
  because React StrictMode's effect cleanup stopped the mixer and the same clip was never restarted. The frame loop
  now resumes the clip for the current phase whenever nothing is playing.

Verified in the browser on the local stack (worker with the dev-only `SIMULATION_CLOCK`, lifestyle simulation
temporarily enabled on the local company and restored to its exact previous settings afterwards):
lounge at 22:50 — three employees resting, two on the same sofa talking (speaker gesturing), no T-pose;
CEO move of the receptionist to an L2 sofa — walked round the reception desk to the elevator, then left L1;
clock to 23:59 — four L1 employees walked to the entrance ("Heading home") and were removed; one stayed until
their staggered end time.

## Environment animation (2026-12-10, `three/systems/ambient.ts`, `Architecture.tsx` SlidingDoors)

No extra draw calls for the material effects: the shared GLB materials are patched once (`onBeforeCompile`) and
driven by one clock uniform (`AmbientClock`, frozen under `prefers-reduced-motion`). Each copy gets its own phase
from a hash of its world position, so copies don't move in sync.

- **Screens:** `Screen_code` scrolls line by line; `Screen_dash` pulses with a sweeping highlight; `Screen_design`
  breathes slowly. This covers every monitor, laptop and presentation display.
- **Server racks:** status LEDs (`LEDPurple`/`LEDWhite`, only in `server-rack`) blink, each LED at its own rate. PC
  case LEDs (`desktop-pc`) fade in and out. Desk LED strips stay static.
- **Trees:** city tree crowns sway in the wind (vertex displacement on the instanced leaf material). Shadows stay
  static.
- **Doors:** every interior doorway now has two sliding leaves. Glass partitions get framed glass with a frosted band;
  solid walls (core, server room, restrooms…) get walnut leaves that follow the wall cutaway. They open when a
  character is within reach of the doorway and close once it is clear. Characters report floor-local positions every
  frame to `characters/presence.ts` (module state, no React renders).
- Tests: `ambient.test.ts` (6) checks the material mapping, the injection into three's real shader chunks, the
  per-kind program cache key and the door proximity box.
- Browser QA (SwiftShader, L4/L2):
  - Doors: Alya was sent through the Design Studio door. 2 of 12 leaves reported open (`userData.open` = 1)
    exactly while she passed; closed before that.
  - Screens and LEDs: two frames a few seconds apart differ on the monitors (1.6 k px) and rack LEDs (7.6 k px),
    while a static control area doesn't change (14 px).
  - Console: no shader compile errors.

## Phase 8 — Lighting, sky, day–night (`three/world/daylight.ts`, `hooks/useDaylightClock.ts`)

- Pure day–night model (tested): sun arc east → west from 06:00 to 18:00, golden-hour warm light near the horizon,
  cool moonlight at night, hemisphere light, sky gradient and haze colours all derived from the local hour.
- The 3D lighting follows the **company world clock** (`/world/clock` server time + company timezone; guests use the
  browser clock). The top-bar light button cycles *auto (follows clock) → pinned day → pinned night*.
  `night` (lamps, lit windows, signage) switches on at dusk and off after dawn.
- Free (street) camera: gradient sky dome + distance fog in the matching palette; the isometric view keeps the app
  backdrop. Camera far planes raised (perspective 300 → 1200 m, ortho −500…900) so the city is not clipped.
- Overview mode (ortho zoom < 11 / free camera > 95 m) — a single `overview` flag in the UI store set by the camera
  rig — shows the full HQ (all floors + roof) and hides room and employee labels.

### Office ⇄ city camera transitions (2026-12-10, `three/cameras/transitions.ts`)

"City overview" and "Office view" now play one continuous eased shot instead of a quick zoom snap. Target, orbit
and zoom all move together with `smoothTime` 0.85 s, and navigation damping goes back to 0.28 s afterwards.
- **City:** pulls back over the district, swinging about 25° around and lifting the view.
- **Office:** comes back onto the active floor, lands on the nearest clean isometric angle (the user's rotation
  quarter is kept) and fits the floor to the viewport again.
- Free camera uses dolly distances instead of zoom. Reduced motion jumps straight to the pose.
- Tests: `camera-transitions.test.ts` (3).
- Browser QA logged the camera every 1.5 s:
  - City: zoom 21 → 18 → 6 → 5, azimuth 45° → 71°.
  - Office: back to zoom 21.3, 45°, 55°.
  - The `overview` flag flips at the right point, and `smoothTime` is restored.

## Phase 9 — Performance (measured, SwiftShader headless, graphics = medium)

Comparable pose = shot 08 (L3, office zoom 30), the pose the baseline was sampled at:

| | Draw calls | Triangles |
|---|---|---|
| Before (box district, no exterior) | 892 | 1,484,077 |
| After — first pass (full-detail vehicles, all casting shadows) | 725 | 2,603,190 |
| After — LOD + shadow policy | **718** | **1,737,190** |

Other poses after the LOD pass: city overview (01) 836 draw calls / 1.69 M triangles; L1 office view (03) 823 / 1.67 M.
FPS is not reported: the headless renderer is software (SwiftShader) and its frame times are not representative.

Measures in place:
- Static city = a handful of merged meshes (ground, facades per style, roofs, props, lamp heads, monorail track).
- Instancing for trees, signal lamps, pedestrians, moving/parked vehicles and the monorail.
- Vehicle LOD1 (~1.2 k triangles; bus 8.6 k) used in the overview and, on low/medium presets, whenever the camera is
  not in close-up; full detail otherwise.
- Moving traffic, monorail and pedestrians do not cast shadows (they are almost always outside the office-sized
  shadow frustum, but an instanced mesh is drawn whole in the shadow pass).
- Population scales with the preset (vehicles 14 / 24 / 34, pedestrians 24 / 48 / 80).

Not done yet: GPU timing on real hardware, frustum culling per city block, impostors for the far skyline.

## QA log

| Date | Check | Result |
|---|---|---|
| 2026-12-09 | `tsc --noEmit` (web) | pass |
| 2026-12-09 | eslint (world, scene, brand files) | pass |
| 2026-12-09 | vitest (web) | 47 / 47 pass (city) → 52 / 52 pass (with daylight tests) |
| 2026-12-09 | Screenshots 01–12 (medium), visually inspected | city, traffic, HQ exterior, plaza, car park, night windows OK; fixed: oversized neighbours swallowing the HQ, uniform grey roofs, white skyline blocks, labels over the overview, camera clipping |
| 2026-12-09 | Screenshots 01–13 with day–night (medium), visually inspected | overview shows the full HQ with crown sign and no labels; dusk (17:42) renders warm sky and golden light; draw calls at the baseline pose 724, triangles 1.74 M |

| 2026-12-10 | Modern exterior (fins, lobby, roof garden): `tsc`, eslint, vitest | pass; vitest 65 / 65 (5 new in `hq-exterior.test.ts`) |
| 2026-12-10 | Exterior screenshots day + night (street, entrance, lobby from L3, roof garden, fins), visually inspected | fins, lobby, revolving door, roof garden and night lights render; no fins inside the lobby |
| 2026-12-10 | Phase 7 NPC routines: `tsc`, eslint, vitest | pass; vitest 73 / 73 (8 new in `npc-behaviour.test.ts`) |
| 2026-12-10 | Phase 7 in browser (lounge chat, floor departure, going home), visually inspected + positions logged | pass after fixing the T-pose; headless SwiftShader runs at ~1 fps, so walks take minutes of wall time |
| 2026-12-10 | Vintage pass 2 (4 assets) Blender previews + in-scene screenshots, visually inspected | pass; coffee-table marble replaced by plain stone after review |
| 2026-12-10 | `add-departments.ts` local run + re-run | 5 rooms, 76 objects, 12 employees, 2 groups; re-run changed nothing |
| 2026-12-10 | L4 screenshots (overview, Developers Hub, Design Studio, Sprint Room/Pantry), visually inspected | all 12 seated at their own desks, no page errors |
| 2026-12-10 | Environment animation: `tsc`, eslint, vitest | pass; vitest 80 / 80 (6 new in `ambient.test.ts`) |
| 2026-12-10 | Environment animation in browser (door walk-through, screen/LED frame diff), console checked | doors open/close with a character, screens and LEDs change between frames, no shader errors |
| 2026-12-10 | Camera transitions: `tsc`, eslint, vitest + browser pose log | pass; vitest 83 / 83; city/office shots ease over ~3 s, overview flag and damping restored |
| 2026-12-10 | `add-room-decor.ts` local run + re-run, API `tsc`, decor screenshots, visually inspected | 21 objects in 17 rooms; re-run added nothing; nothing blocks a door or walkway |
| 2026-12-10 | Character animation pass 2: `tsc`, eslint, vitest + headless motion log + clip preview screenshots | pass; vitest 103 / 103 (6 new); accel, corner braking, giving way, stepped turns and fidgets observed; `idle_watch` pose fixed after review |
| 2026-12-10 | Re-planning + elevator landing doors: `tsc`, eslint, vitest + headless corridor/lift logs + screenshots | pass; vitest 108 / 108; walker stops for a standing colleague and squeezes past (≈0.45 m); lift doors open 1.0 / close 0.02; two bugs fixed after review (walk-through, hidden leaves) |

## Not started / open

- Phase 6: no new rig. Foot IK on stairs is still open. Spring bones only matter for the base VRM fallback, which no employee uses.
- `add-room-decor.ts` and `add-departments.ts` have not been run on production (they need approval).
