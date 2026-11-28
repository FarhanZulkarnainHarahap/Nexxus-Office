# Asset Recovery Report — Phase 4

Date: 2026-11-27 · Scope: `~/nexxus-backups/` and any recoverable 3D assets from the earlier "Nexxus AI Tower" work.

## 1. What exists

| Location | Contents |
|---|---|
| `~/nexxus-backups/blender-scripts-20261120-1731.tgz` | 8 files: Blender scripts + `character_design.json` |
| `~/nexxus-backups/blender-scripts-20261120-1748.tgz` | Same set, newer `build_anime_characters.py` / `cast_pipeline.py`, plus `headless_cast.py`, `headless_face_shots.py` |
| `~/nexxus-backups/nexxus-ai-office-pre-phase4-*.tgz` | Snapshot of this repo taken before Phase 4 (made by this phase, not a recovery source) |

**No GLB, .blend, texture or render files survived.** A filesystem search (`find ~ -name '*.glb'`) found none outside this repo. The previous `nexxus-ai/` project (web app, 32 character GLBs, tower GLBs, `blender/` folder) no longer exists on disk. Nothing in this report claims those models were recovered.

## 2. Script inventory (1748 snapshot)

| Script | Lines | Purpose | Status |
|---|---|---|---|
| `build_nexxus_tower.py` | 2405 | Procedural 4-floor tower: slabs, walls, facade, ~30 room "recipes", furniture built from bevelled boxes/cylinders (`MB` batched mesh builder), seat/room anchor empties | Not run as a whole (it rebuilds a different 40×24 m tower and depends on the deleted `.blend` scene). **Reused:** the `MB` builder pattern, auto box-UVs, seat-anchor convention, room programme list. |
| `export_tower.py` | 99 | Exports tower/floors/furniture library GLBs | Not reusable as-is (expects the tower collections). Export settings informed `nx_common.export_glb`. |
| `render_views.py` | 66 | Camera renders of the tower | Superseded by `nx_common.render_thumbnail`. |
| `build_anime_characters.py` | 1593 | Procedural rigged "semi-realistic anime" employee generator (18-bone rig, 22 clips, face shape keys) | **Tested headless — runs** (see §3). Quality not acceptable for production. |
| `character_design.json` | 270 | Per-employee build/outfit/extras for 32 legacy agents | Data only; identity manifest it depends on (`characters.json`) is lost. |
| `cast_pipeline.py`, `headless_cast.py`, `place_employees.py`, `lab_tools.py`, `headless_face_shots.py` | 23–144 | Batch build/export/placement helpers for the old CharacterLab `.blend` | Depend on the deleted `.blend` scenes; not runnable without it. |

## 3. Test of the character generator

Run on Blender 5.2.1 LTS, headless (`blender.exe -b --python …`) with a reconstructed one-character manifest (the original `characters.json` is lost):

- Build: **succeeds** — 22 meshes, 18 bones, **42,652 triangles**, 1.2 s.
- Export: fails as shipped (`KeyError: 'idle'` — actions must be built first); succeeds after calling `build_actions()` + `build_face_actions()`: 1.84 MB GLB.
- Render review (front + face): limbs are swept tubes, clothing has no folds, hair is rigid shell strips, skin/fabric read as waxy plastic, and the exported default pose is the last keyed clip (arms raised).

**Verdict:** the generator works but cannot produce the "semi-realistic anime, detailed layered hair, clothing folds, natural proportions" quality the brief requires. It is not used in this phase.

### Recommended character pipeline (next phase, all free)

1. **VRoid Studio** (free, pixiv; VRoid models you create are yours to use commercially) — author each employee: layered hair, anime face, outfits.
2. Export **VRM 1.0** → import into **Blender** with the free *VRM Add-on for Blender* (MIT).
3. Retarget animations from **Mixamo** (free with an Adobe account — requires the user's sign-in; Mixamo animations are licensed for use in projects) or author clips in Blender. Keep a shared humanoid rig so all employees share clips.
4. Export GLB (or load `.vrm` directly with `@pixiv/three-vrm`, MIT) and keep the existing app contract: sitting height 0.47–0.50 m, face +Z, seat anchors from `seats` metadata.

## 4. What was produced instead (Phase 4)

- **37 Poly Haven CC0 models** (32 used in the catalog after removing unsuitable/dated ones) — downloaded via the public API, provenance in `tools/assets/source/polyhaven/provenance.json`, processed by `tools/assets/blender/process_polyhaven.py`.
- **43 original custom models** built in Blender by `tools/assets/blender/build_custom.py` (reception desk, illuminated NEXXUS logo wall, office/standing/executive desks, ergonomic & conference chairs, monitor setups with generated screen content, conference table, billiard table, kitchen set, server rack, elevator, staircase, doors, restroom fixtures, art, etc.), textured with 19 Poly Haven CC0 texture sets.
- Full list with licences, dimensions, triangle counts and file sizes: `web/public/models/ASSET_MANIFEST.md`.

## 5. Sources that need the user

| Source | Requirement | Status |
|---|---|---|
| Sketchfab | Account + API token for downloads | Not used |
| BlenderKit | Account (free tier) + Blender add-on login | Not used |
| Fab | Epic account; per-asset licence check | Not used |
| Mixamo | Adobe account | Needed for the character phase |
