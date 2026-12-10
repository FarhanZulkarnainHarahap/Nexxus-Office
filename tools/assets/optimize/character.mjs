// Publish a Meshy auto-rigged character for the office (same standard as the existing employees):
//   <slug>/original/meshy-rigged.glb  (kept untouched)  →  <slug>/<slug>.glb
//   WebP textures (base colour + normal 2048², metallic-roughness 1024²), embedded preview animations dropped
//   (the office drives the rig), dedup/prune. Then run finger-rig.mjs <slug> to add the 30 finger joints.
// Usage: node tools/assets/optimize/character.mjs <slug> [source.glb]
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) { console.error("usage: node character.mjs <slug> [source.glb]"); process.exit(1); }
const dir = path.join(ROOT, "web/public/models/characters", slug);
const src = process.argv[3] ?? path.join(dir, "original", "meshy-rigged.glb");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) a.dispose();
// Newer Meshy rigs name the chain Hips→Spine02→Spine01→Spine→neck; normalise to Mixamo (Spine→Spine1→Spine2→Neck)
// so the office's Mixamo→VRM humanoid map (web/src/three/characters/vrm.ts) resolves every bone.
const skinJoints = doc.getRoot().listSkins()[0]?.listJoints() ?? [];
if (skinJoints.some((j) => j.getName() === "Spine02")) {
  const rename = { Spine: "Spine2", Spine01: "Spine1", Spine02: "Spine", neck: "Neck", head_end: "HeadTop_End" };
  const byName = new Map(skinJoints.map((j) => [j.getName(), j]));
  for (const [from, to] of Object.entries(rename)) byName.get(from)?.setName(`__${to}`); // two-phase: Spine is both a source and a target
  for (const j of skinJoints) if (j.getName().startsWith("__")) j.setName(j.getName().slice(2));
}
for (const j of skinJoints) if (!/^mixamorig[:_]/.test(j.getName()) && j.getName() !== "headfront") j.setName(`mixamorig:${j.getName()}`);
const joints = doc.getRoot().listSkins()[0]?.listJoints().map((j) => j.getName()) ?? [];
if (!joints.some((n) => /Hips$/.test(n))) throw new Error(`${src}: no humanoid skin (expected Mixamo-style joint names)`);
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: "webp", slots: /^(baseColor|normal)/, resize: [2048, 2048] }),
  textureCompress({ encoder: sharp, targetFormat: "webp", slots: /^metallicRoughness/, resize: [1024, 1024] }),
  dedup(), prune(),
);
const out = path.join(dir, `${slug}.glb`);
await io.write(out, doc);
const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0);
console.log(`${slug}: ${joints.length} joints, ${tris.toLocaleString()} tris, ${(fs.statSync(out).size / 1024).toFixed(0)} KB → ${path.relative(ROOT, out)}`);
