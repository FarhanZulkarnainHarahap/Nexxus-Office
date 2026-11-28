# Phase 4–5 Report — Premium 3D Office & Production Asset Pipeline

Date: 2026-11-27. Architecture unchanged: Next.js `web/` + Express `api/` + BullMQ worker.

## 1. Outcome

| Acceptance criterion | Status |
|---|---|
| Next.js / Express architecture intact | ✅ No core module rewritten; auth, tasks, worker, Socket.IO, progress calculation untouched |
| Real interactive 3D objects | ✅ Every object is an independent, selectable `OfficeObject` rendered from GLB |
| Production GLB furniture replaces temporary models | ✅ 75 GLB assets; **every** catalog row (79 incl. 4 legacy aliases) has a GLB. Procedural models remain only as a code fallback |
| Realistic materials & lighting | ✅ CC0 PBR textures (floors, plaster, wood, marble, leather, fabric), env reflections, soft shadows, N8AO, downlights, day/night |
| Modular editable furniture | ✅ |
| Build Mode works with new assets | ✅ placement (floor/surface/wall), move, rotate, duplicate, delete, collision, materials, **undo/redo**, thumbnails, 3D preview — verified end-to-end in a browser |
| Thumbnails show actual models | ✅ rendered from the processed models in Blender |
| Licences documented | ✅ `web/public/models/ASSET_MANIFEST.md` |
| Existing saved layouts compatible | ✅ "Headquarters" untouched (55 objects on L1) and renders with production models via aliases |
| Camera controls | ✅ iso/free, rotate, zoom, pan, floor switch, room / employee / object focus, wall modes |
| Day & night | ✅ |
| Performance measured | ⚠️ counters measured; FPS **not** measurable in this environment (see §6) |
| Tests pass | ✅ api 29/29, web 10/10, typecheck + lint clean, production build OK |
| Characters | ⏭ out of scope by brief — placeholder figures remain; pipeline recommendation in `ASSET_RECOVERY_REPORT.md` |

## 2. Rooms completed — "Nexxus HQ" (new office, 28 × 18 m floors)

- **L1 Operations & Reception (9 rooms, 116 objects):** Reception *(reference room)* with marble floor, fluted-oak/marble reception desk, illuminated NEXXUS logo wall, waiting lounge; Data Entry; Elevator & Stairs core; Administration; Pantry & Coffee Lounge; Guest Lounge; Prayer Room; Restrooms; Coffee Bar.
- **L2 Technology & Creative (8 rooms, 109):** Programmer Department (dual/triple-monitor workstations, standing desk), Meeting Room, core, Server Room, UI/UX Studio, Collaborative Workspace, Research, QA.
- **L3 Executive & Recreation (8 rooms, 84):** CEO Executive Office, Executive Meeting Room, core, Project Manager Office, Billiard Room, Relaxation Lounge, Coffee Bar, Interior Designer Studio. Terrace: not built (needs an exterior/balcony system).

Created by `npm run layout:hq` (non-destructive — creates a separate office). Employees were reassigned to HQ workstations with `--assign-workstations`; the original assignments are backed up in `api/.dev-data/workstations-backup-1795751010938.json`.

## 3. Screenshots

`docs/screenshots/phase4/before/` (pre-phase build, reconstructed from the backup snapshot) and `docs/screenshots/phase4/after/`:
floors 1–3 (1920×1080), floors 1–2 and Build Mode (1366×768), night floors 1–3, close-ups (reception, programmer, CEO, billiard), Build Mode, furniture placement, legacy Headquarters.

## 4. Changes

**Backend (`api/`)** — 3 additive migrations (no data removed):
`furniture_asset_metadata` (placement, rotation/scale defaults, collision, seats, materialOptions, triangles, source/author/attribution, aliasOf, updatedAt), `room_doors` (`Room.doors`), `asset_lods` (`FurnitureAsset.lodUrls`).
New scripts: `scripts/sync-assets.ts` (`npm run assets:sync`), `scripts/create-hq.ts` (`npm run layout:hq`). Tests: `tests/api.test.ts` (+3 catalog/alias/door tests).

**Frontend (`web/`)**:
`three/furniture/GlbModel.tsx` (GLB cache, InstancedMesh batching, tints, LOD), `three/scenes/OfficeScene.tsx` (rewrite), `three/scenes/Architecture.tsx` (PBR shell, windows, solid/glass walls, doors, downlights), `three/systems/{placement,walls}.ts`, `three/cameras/CameraRig.tsx` (focus+zoom, LOD, floor-size fit), `hooks/useBuildActions.ts`, `stores/{build-history,perf,ui}.ts`, `components/build-mode/{build-mode-panel,asset-preview}.tsx`, `components/office/{office-viewport,viewport-controls}.tsx`, `types/api.ts`, `src/__tests__/office-systems.test.ts`, `public/models/**`, `public/textures/**`.

**Tooling:** `tools/assets/**` (fetcher, Blender pipeline, publisher, manifest), `tools/screenshots/capture.mjs`.

## 5. Assets

75 production GLBs (32 Poly Haven CC0, 43 original Blender models) + 19 LOD1 variants; 19 Poly Haven CC0 texture sets downloaded (13 published as web textures for the architecture, the others embedded in custom GLBs) + 1 derived (`marble_floor`). 36 MB models, 4.5 MB textures. Details: `web/public/models/ASSET_MANIFEST.md`.

## 6. Performance (measured, Nexxus HQ L1 overview, 1920×1080)

Measured in headless Chromium with **SwiftShader (CPU WebGL)** — frame times there (1.5–3.7 s) say nothing about real GPUs, so **no FPS claim is made**. Hardware-independent renderer counters:

| Preset | Draw calls | Triangles / frame (incl. shadow pass) |
|---|---|---|
| Before LOD | 1,430–2,000 | 2.44 M (low) – 3.66 M |
| Low (after) | 1,404 | 0.87 M |
| Medium / High / Ultra (after) | 1,964–1,970 | 1.30 M |

LOD + capped photoscans cut triangles by **64%**. Remaining bottleneck: **draw calls** (~1.4–2k), mostly from many small architectural meshes (window mullions, frames, door frames) and multi-part GLBs. Next step: static batching of the architecture per material (`mergeGeometries`) and merging GLB sub-meshes that share a material. To read real FPS on your machine, enable the stats overlay (activity icon, bottom-left of the viewport).

## 7. Known limitations

- Employee figures are placeholders (characters are the next phase).
- No ceilings in cutaway view, so ceiling fixtures are not placed; "recessed lights" are emulated with spot-light pools.
- Wall décor hides when its wall is cut away (Sims-style) — by design.
- Duplicate texture images across custom GLBs (shared materials are embedded per file) inflate download size; a shared material/texture atlas is a follow-up.
- Exterior terrace not implemented. Interior walls are axis-aligned rectangles only.
- The in-app catalog has no category for "Architecture" doors/windows that cut walls — doors are part of the room data (`Room.doors`), the `door-glass` asset is decorative.
- Screenshot timing under CPU rendering can show a stale floor-tab highlight; the DOM state is correct (verified).

## 8. Recommended next steps

1. Character phase: VRoid → VRM → Blender pipeline, shared rig + Mixamo clips (needs the user's Adobe sign-in).
2. Draw-call reduction (static batching) and a shared texture atlas for custom assets.
3. Navmesh generation from `deriveWalls()` + interaction points (`seats`, `interactionPoints` are already in the catalog).
4. Room editing in Build Mode (resize rooms, place doors) using the `Room.doors` model.
