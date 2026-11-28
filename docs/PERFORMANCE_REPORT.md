# Performance Report

_Last updated: 2026-11-27_

## How these numbers were measured, and what they cannot show

All measurements come from `PerfProbe` (`web/src/three/systems/perf-probe.tsx`), read through `window.__nexxusPerf` by `tools/screenshots/capture.mjs`. They were taken in **headless Chromium with SwiftShader (CPU rendering)** at 1920×1080.

- **Draw calls, triangles, geometries and textures are exact.** They count what WebGL was asked to draw, so they do not depend on the GPU.
- **Frame times and FPS are not meaningful here.** SwiftShader takes 0.5–4 s per frame whatever the optimisation. They are kept in the JSON files for completeness, but **no FPS claim is made**. A real-GPU run is still to do (see the last section).

Raw data:

| File | Contents |
|---|---|
| `docs/screenshots/final/1920/perfchars-L2-1920x1080.json` | Character cost: 0, 1 and all characters, Low and High |
| `docs/screenshots/final/1920/perfchars-L2-before-outline-fix-1920x1080.json` | The same measurement before the outline fix |
| `docs/screenshots/final/1920/perfstage-1920x1080.json` | Nine-character lineup |
| `docs/screenshots/phase4/perf/`, `docs/screenshots/phase6/perf-batching/` | Static batching, before and after |

## 1. Office geometry: static batching (HQ L1, overview)

| Preset | Draw calls before | Draw calls after | Geometries before → after |
|---|---|---|---|
| Low | 1,404 | **582** | 669 → 295 |
| Medium / High / Ultra | ~1,970 | **~845–859** | 669 → 295 |

What reduced them:

- Walls, partitions and floors are merged per material (`mergeParts`).
- Each GLB is merged per material, after dequantising its vertex data.
- Repeated untinted assets are drawn as InstancedMeshes when there are two or more.
- LOD1 models are used when zoomed out.

**The aspirational target of under 500 draw calls on a full floor is not met.** L1 is the densest floor; L2 measures 198–210 calls on Low and 373 on High without characters. Next steps are in `IMPLEMENTATION_ROADMAP.md` §3.1 (merge static furniture per room, atlas small props).

## 2. Character cost (HQ L2; 4 characters were on that floor at the time)

The diagnostic `characterLimit` caps how many characters render on the floor. Each row is a separate measurement.

| Preset | Characters | Draw calls | Triangles | Per-character cost |
|---|---|---|---|---|
| Low | 0 | 210 | 353k | — |
| Low | 1 | 211 | 389k | |
| Low | 4 | 250 | 499k | ≈ **+10 calls, +36k triangles** |
| High | 0 | 373 | 696k | — |
| High | 1 | 413 | 836k | |
| High | 4 | 533 | 1,257k | ≈ **+40 calls, +140k triangles** |

- **Low:** one pass over the 36k-triangle mesh. Outlines are off and shadows disabled.
- **High:** the main pass, the MToon outline pass and the shadow-map pass.

**Fix made during this measurement.** On Low, the MToon outline pass was still drawn at zero width, which doubled each character's cost. The outline material is now hidden when outlines are off (`vrm.ts`). With 4 characters on Low, draw calls went from 278 to **250** and triangles from 633k to **499k**. That is −46% of the characters' share; the per-character cost dropped from about +70k to +36k triangles.

**Nine characters on one floor in the office** was not measured directly; employees are spread across floors. Extrapolating linearly from the table gives roughly +90 calls on Low and +360 on High. That is an estimate, not a measurement.

## 3. Nine-character lineup (`/employees`, High, measured)

| Characters | Draw calls | Triangles | Geometries | Textures |
|---|---|---|---|---|
| 9 | 725 | 2.52M | 16 | 147 |

That is about 80 calls and 280k triangles per character. On top of the main, outline and shadow-map passes, `ContactShadows` re-renders every character each frame. Geometries are shared between clones (16 in total), so memory stays flat as characters are added.

**Possible improvement (not done):** render the lineup's contact shadow once, or at a lower rate, and drop outlines in the lineup at small sizes.

## 4. Measurement-tooling fixes made during this audit

- `PerfProbe` now disables per-frame counter resets itself (`gl.info.autoReset = false`). Previously only the office canvas did this, so the lineup reported 0 draw calls. That earlier result was discarded.
- Screenshots use `animations: "disabled"`. Under SwiftShader, CSS transitions stall and a floor tab's highlight could lag the real (correct) state.
- The capture script now waits for real renderer samples before the first screenshot. A first L1 overview had been captured before the scene had loaded.

## 5. Still to measure on real hardware

1. A machine with an integrated GPU, and one with a discrete GPU, at 1920×1080 and 1366×768.
2. On each, measure presets Low and High and floors L1–L3, using `node tools/screenshots/capture.mjs --base <url> perf perfchars:1 perfchars:2 perfstage` after removing the `--use-angle=swiftshader` flags from `capture.mjs` so Chromium uses the GPU, or the in-app stats overlay (viewport → stats).
3. Record FPS, p95 frame time and, if available, GPU memory.
