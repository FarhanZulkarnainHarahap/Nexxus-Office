# Character Asset Report

_Last updated: 2026-11-27_

## Summary (updated 2026-11-28)

| Item | Status |
|---|---|
| Nine distinct role characters: 5 male, 4 female, with suits, batik, smart-casual and tech-casual outfits | **Integrated.** Generated and rigged by the owner in Meshy AI (Mixamo skeleton), processed by `tools/characters/process.mjs` |
| Alternate character (silver-haired executive) | Processed (`executive-alt`); selectable once the Appearance UI exists |
| Runtime support for Mixamo-rigged GLB (bone mapping to the VRM humanoid, foot offset, cm-scaled armature) | **Implemented** and covered by tests |
| All 22 office animation clips on the new rigs | Working: sit, walk, type, read and drink verified visually (`docs/screenshots/characters/`) |
| Hand placement in some poses (seated hands drift outward; drinking hand does not reach the mouth) | **Needs tuning.** Clips were authored for the VRM proportions; per-skeleton pose offsets or hand IK are still to do |
| Facial animation (blink, talking mouth) on the new characters | **Not available.** Meshy GLBs have no blendshapes |
| Hair and clothing secondary motion | Not available (no spring bones in these rigs) |
| Employee Appearance customisation UI and backend persistence | **Not implemented yet** |
| Usage rights of the Meshy outputs | **Owner to confirm** which Meshy plan they were generated under (plan terms govern ownership/licence) |
| Employee names vs. new genders | Aiko Tanaka, Dewi Lestari and Sofia Rahman are now male characters, and Rafael Moreno is now female. **Owner to decide** whether to rename; nothing was changed |

### Character → role mapping

| Model id | Role | Look |
|---|---|---|
| executive | ceo | Black three-piece suit, glasses, slicked black hair |
| project-manager | project-manager | Chestnut bob, beige blazer, ID badge |
| programmer | programmer | Blue-black messy hair, glasses, hoodie, headphones, sneakers |
| ui-ux-designer | designer | Long wavy auburn hair, lavender cardigan, wide-leg trousers |
| data-entry | data-entry | Long-sleeved brown batik shirt, ID lanyard |
| researcher | researcher | Ash-gray ponytail, white blouse, navy vest |
| qa-engineer | qa | Ash-brown undercut, navy polo, khaki chinos, white sneakers |
| interior-designer | interior-designer | Black high bun, green modern batik blouse |
| administrative | admin | Light-blue shirt, striped tie |

### Pipeline (`node tools/characters/process.mjs [id]`)

1. Sources stay in `tools/characters/source/meshy/` (git-ignored, 10 files, ~170 MB). The mapping lives in `tools/characters/characters.source.json`.
2. Embedded animations are removed (Meshy adds Running and Walking previews).
3. The humanoid skeleton is validated (16 required Mixamo bones).
4. UV-island gaps are padded.
5. Textures are compressed to WebP: colour and normal ≤2048 px, metal-roughness ≤1024 px.
6. Output: 3.4–5.1 MB per character in `web/public/models/characters/<id>/<id>.glb`. `characters.json` gets the role slots and the model catalogue.

### Rendering fix found during integration

White streaks appeared along clothing seams. Several causes were tested and ruled out one by one: WebP normal compression, the normal map itself, atlas gaps, and environment reflections. The real cause was **mipmap bleeding between tightly packed UV islands**: a dark suit island sitting next to white shirt and skin islands. Mipmaps are now disabled for these characters' textures (`vrm.ts`). Before and after renders are in `docs/screenshots/characters/`. Trade-off: slight texture shimmer when a character is very small on screen.

## History: why VRoid was not used (superseded)

- VRoid Studio is the free tool chosen for anime-style VRM characters. It is **not installed** on this machine: only `wallpaper_engine` is in the Steam library, and there is no VRoid folder on C: or D:.
- VRoid Studio is a GUI application. It has no headless or CLI mode for building avatars.
- Modelling nine clothed, rigged anime characters by script in Blender would not reach production quality. The earlier tube-limb approach was explicitly rejected.
- No paid assets or services were bought. None were used.

## The base model (in repo)

| Field | Value |
|---|---|
| File | `web/public/models/characters/base/pixiv-vrm1-sample.vrm` (10.8 MB) |
| Source | https://github.com/vrm-c/vrm-specification/tree/master/samples/VRM1_Constraint_Twist_Sample |
| Author | pixiv Inc. |
| License | VRM Public License 1.0. Avatar use: everyone. Commercial use: corporation. Modification and redistribution: allowed. Credit: not required. |
| Geometry | 3 skinned meshes, 36,470 triangles, 13 materials, 19 textures |
| Extras | `VRMC_springBone` (hair and skirt), 14 `VRMC_node_constraint` twist/roll helpers (sleeves) |

## Runtime pipeline (implemented)

**1. Load once per URL.** `web/src/three/characters/vrm.ts` → `loadVrmTemplate`. It loads the file with GLTFLoader plus `VRMLoaderPlugin`, then records each humanoid bone's rest pose, its parent's world rotation, the hips height and the overall height.

**2. Clone per employee.** `instantiate()` uses a SkeletonUtils clone, so geometry and textures are shared. Materials are cloned, and multiplicative palette tints are applied by VRoid material name (HAIR / Tops / Bottoms / Shoes / EyeIris / SKIN). The outline width is set to 0 on lower graphics presets. VRM node constraints are rebuilt on each clone (`cloneConstraints`) and updated after the animation mixer runs. Without this, sleeves stay in the T-pose.

**3. Clips.** `web/src/three/characters/clips.ts`. Animations are authored in code as world-aligned humanoid Euler deltas and retargeted to each model's own rest pose:

```
local = inv(parentWorldRest) · Δ · parentWorldRest · localRest
```

Any VRM 1.0 humanoid, including VRoid exports, therefore gets the same animations with no per-model work.

**4. Clips available.** There are 22:

| Category | Clips |
|---|---|
| Movement | idle, walk, run, stairs_up, stairs_down |
| Sitting | sit_down, stand_up, sit_idle |
| Work | typing, mouse, reading, writing |
| Social and meetings | talking, listening, meeting |
| Breaks and daily life | drinking, eating, billiards, resting, praying |
| Other | door_open, waiting |

`talking` and `meeting` also animate the `Fcl_MTH_A` mouth morph. Blinking uses `Fcl_EYE_Close`.

**5. Behaviour.** `Character.tsx` runs a state machine:

```
idle → standing (stand_up) → walking (A* path, 1.25 m/s; run at 2.6 m/s beyond 14 m) → sitting (sit_down) → settled (activity loop)
```

- Crossfades last 0.35 s.
- Navigation: `systems/navigation.ts` uses a 0.2 m grid, agent radius 0.22 m, and A* with string pulling. Other characters' cells count as dynamic obstacles.

**6. What drives behaviour.** Only backend state does:

- A real task sets WORKING plus an activity at the workstation.
- WAITING_INPUT and WAITING_APPROVAL play `waiting`.
- The server-side daily-life simulation (`api/src/simulation/routine.ts`) reserves objects and marks its state `simulated: true`. In the office these characters show a **"sim"** badge, so simulated routine is never shown as real work.

**7. Per-role models.** `web/src/three/characters/manifest.ts`:

- A role whose `model` is set loads that VRM, unmodified (no palette tint), at the role's `height`.
- If the file is missing or broken, the code logs a warning and falls back to the tinted base model. The office never breaks.

## Exact steps for the user: creating the nine characters in VRoid Studio

VRoid Studio is free (pixiv) for Windows and macOS. Get it from https://vroid.com/en/studio or from Steam.

1. **Install and open VRoid Studio.** Choose **New** and pick the feminine or masculine base that fits the role.
2. **Design the character** in the Face, Hair, Body and Outfit tabs. Use the built-in outfit presets or texture editor. Targets from the reference sheet:

   | Role key | Target look |
   |---|---|
   | `ceo` | Dark business suit, tie, polished shoes |
   | `programmer` | Collared shirt, slacks |
   | `designer` | Blazer over a light top |
   | `data-entry` | Black blazer and skirt |
   | `project-manager`, `researcher`, `qa`, `interior-designer`, `admin` | Business-casual variations, each distinct at office distance |

   Keep silhouettes and colours distinct between roles, because the office camera is isometric and far away.
3. **Export the model.**
   1. Use the **Export / VRM Export** button at the top right.
   2. Choose **VRM 1.0**.
   3. In the export optimisation panel, reduce polygons and merge materials and textures. Target **≤ 40k triangles**, a **2048 px texture atlas**, and **≤ 8 materials**.
   4. Fill in the metadata: title = role, author = you, avatar permission and commercial use set so the company can use it.
   5. Keep the VRoid default material names, because they drive palette and outline handling.
4. **Save the file** as `web/public/models/characters/<role-key>.vrm`, for example `ceo.vrm`.
5. **Register it.** Edit `web/public/models/characters/characters.json` and set `"model": "/models/characters/<role-key>.vrm"` for that role. Adjust `height` in metres if needed.
6. **Check it.** Reload `/employees`, which shows the lineup and the clip selector, and `/employees/<id>`. Check:
   - sitting (hips offset), typing (hands at the desk), walking;
   - sleeves and skirt clipping.

   If seated hips look too high or low for a model with very different proportions, the offset scales automatically with `hipsHeight`. Report any outliers.
7. **Optional compression.** VRM files can be compressed with `npx @gltf-transform/cli` using `meshopt` and `webp` (VRM extensions are kept). Test the result in the app before committing it.

### Optional: Blender and Mixamo

- **Blender.** Can adjust a VRoid export: tweak outfits, merge meshes, reduce polygons. Use the free *VRM Add-on for Blender* to import and export VRM 1.0. Re-export as VRM 1.0 so the humanoid bone mapping is kept.
- **Mixamo.** Free with an Adobe account, and its animations may be used in projects. **However, the raw FBX files may not be redistributed as standalone assets.** The app does not need Mixamo, because all 22 clips are authored in code and retarget automatically. If Mixamo clips are added later, bake them into the app's clip format rather than committing raw Mixamo FBX files to a public repository.

## Known limitations of the character system

- One base model; the nine role characters are palette variants, as described above.
- Spring bones (hair and skirt physics) are **not simulated on clones**: hair stays at rest. They could be added later with a per-clone `VRMSpringBoneManager`.
- There is no foot IK. Feet can slide slightly on turns, and stairs clips are not linked to step geometry.
- `door_open` is not triggered automatically when a path crosses a doorway.
- Leaving a floor removes the character. Only arrival from the elevator is animated.
- Facial expressions are limited to blinking and the talking mouth.
- FPS with many characters can't be measured in this environment (SwiftShader CPU rendering). See `PERFORMANCE_REPORT.md`.
