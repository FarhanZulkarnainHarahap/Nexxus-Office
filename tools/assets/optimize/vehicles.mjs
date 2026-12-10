// Vehicle pipeline: the owner's Meshy transport GLBs (web/public/models/characters/asset3dtransportation, kept
// untouched) → web-ready GLBs in web/public/models/vehicles/.
//   • untextured raw sculpts (0.7–1.6 M tris) are decimated to a few thousand triangles and get stylised
//     vertex colours (paint = white so the runtime material colour tints it, dark glass band, dark tyres);
//   • the textured bus keeps its baked textures, downscaled to 1024² WebP;
//   • every model's long axis (X) is turned onto Z, it sits on y=0, is centred, scaled to a real length (m).
//     NOTE: the sources' nose is at −X, not +X as this step assumes, so the output faces −Z; the runtime
//     (useVehicleMesh in web/src/three/world/City.tsx) turns it half a circle. If you change this step to
//     put the nose at +Z, remove VEHICLE_MODEL_TURN there or every vehicle drives backwards again;
//   • meshopt-compressed (three's GLTFLoader decodes it via drei's useGLTF).
// The sources are single meshes: wheels are not separate, so wheel rotation is not possible.
// Usage: node tools/assets/optimize/vehicles.mjs
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, simplify, prune, dedup, meshopt, textureCompress } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = path.join(ROOT, "web/public/models/characters/asset3dtransportation");
const OUT = path.join(ROOT, "web/public/models/vehicles");

/** id, source, real length (m), triangle budget, colouring rule (normalised height bands) or null = textured. */
const VEHICLES = [
  { id: "suv", file: "Meshy_AI_Modern_Electric_SUV_20261130_generate.glb", length: 4.7, tris: 9000, lod: 1200, bands: { tyre: 0.24, glassFrom: 0.58, glassTo: 0.9 } },
  { id: "cargo-truck", file: "Meshy_AI_Electric_Cargo_Truck_20261130_generate.glb", length: 6.6, tris: 9000, lod: 1200, bands: { tyre: 0.2, glassFrom: 0.52, glassTo: 0.82, cabOnly: true } },
  { id: "bus", file: "Meshy_AI_Modern_Luxury_Bus_20261130_image-to-3d-texture_remesh_tri.glb", length: 11.5, tris: 30000, lod: 3000, bands: null },
  { id: "monorail", file: "Meshy_AI_Futuristic_Monorail_Train_20261130_generate.glb", length: 16, tris: 9000, lod: 1500, bands: { tyre: 0.12, glassFrom: 0.5, glassTo: 0.8 } },
];

const PAINT = [1, 1, 1], GLASS = [0.16, 0.22, 0.28], TYRE = [0.09, 0.09, 0.1], TRIM = [0.55, 0.57, 0.6];

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
fs.mkdirSync(OUT, { recursive: true });
const report = [];

for (const v0 of VEHICLES) for (const variant of ["", "-lod1"]) {
  const v = variant ? { ...v0, tris: v0.lod } : v0;
  const src = path.join(SRC, v.file);
  if (!fs.existsSync(src)) { console.warn(`skip ${v.id}: ${v.file} missing`); continue; }
  const doc = await io.read(src);
  const root = doc.getRoot();
  const before = countTris(doc);
  await doc.transform(weld({ tolerance: 0.0001 }));
  const ratio = Math.min(1, v.tris / Math.max(1, countTris(doc)));
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01, lockBorder: false }));

  // Bake: long axis X → +Z, floor at y=0, centred, real-world scale.
  const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
  const box = bounds(prims);
  const scale = v.length / (box.max[0] - box.min[0]);
  const cx = (box.min[0] + box.max[0]) / 2, cz = (box.min[2] + box.max[2]) / 2, y0 = box.min[1], h = box.max[1] - box.min[1];
  for (const p of prims) {
    const pos = p.getAttribute("POSITION"), nrm = p.getAttribute("NORMAL");
    const n = pos.getCount();
    const colors = v.bands ? new Float32Array(n * 3) : null;
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      pos.getElement(i, a);
      const yn = (a[1] - y0) / h, xn = (a[0] - box.min[0]) / (box.max[0] - box.min[0]);
      // rotate +X → +Z (x' = -(z), z' = x), centre, scale
      pos.setElement(i, [-(a[2] - cz) * scale, (a[1] - y0) * scale, (a[0] - cx) * scale]);
      if (nrm) { nrm.getElement(i, b); nrm.setElement(i, [-b[2], b[1], b[0]]); }
      if (colors) {
        const ny = nrm ? Math.abs(b[1]) : 0;
        let c = PAINT;
        if (yn < v.bands.tyre) c = TYRE;
        else if (yn > v.bands.glassFrom && yn < v.bands.glassTo && ny < 0.75 && (!v.bands.cabOnly || xn > 0.7 || xn < 0.3)) c = GLASS;
        else if (yn < v.bands.tyre + 0.06) c = TRIM;
        colors.set(c, i * 3);
      }
    }
    if (colors) p.setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(colors).setBuffer(root.listBuffers()[0]));
    const mat = p.getMaterial() ?? doc.createMaterial(v.id);
    if (colors) mat.setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.45).setMetallicFactor(0.15);
    mat.setName(`${v.id}-body`);
    p.setMaterial(mat);
  }
  if (!v.bands) await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", resize: variant ? [256, 256] : [1024, 1024] }));
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const out = path.join(OUT, `${v.id}${variant}.glb`);
  await io.write(out, doc);
  const after = countTris(doc);
  report.push({ id: v.id + variant, source: v.file, trianglesBefore: before, trianglesAfter: after, lengthM: v.length, bytes: fs.statSync(out).size, textured: !v.bands });
  console.log(`${v.id}${variant}: ${before.toLocaleString()} → ${after.toLocaleString()} tris, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(path.join(OUT, "vehicles.json"), JSON.stringify({ generatedBy: "tools/assets/optimize/vehicles.mjs", license: "Owner-supplied Meshy AI generations", vehicles: report }, null, 2) + "\n");

function countTris(doc) {
  return doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute("POSITION").getCount()) / 3, 0);
}
function bounds(prims) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], a = [0, 0, 0];
  for (const p of prims) {
    const pos = p.getAttribute("POSITION");
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], a[k]); max[k] = Math.max(max[k], a[k]); } }
  }
  return { min, max };
}
