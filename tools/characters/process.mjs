#!/usr/bin/env node
/**
 * Employee character pipeline: rigged source GLB (Mixamo skeleton) → optimized web GLB + manifest.
 *
 *   node tools/characters/process.mjs            # all characters in characters.source.json
 *   node tools/characters/process.mjs programmer # one character
 *
 * Per character: drop embedded animations (the office uses its own retargeted clips), prune and
 * dedupe, pad UV islands, compress textures to WebP (base colour/normal ≤2048 px, metal-roughness ≤1024 px), validate
 * the humanoid skeleton, then write web/public/models/characters/<id>/<id>.glb and update
 * web/public/models/characters/characters.json (role slots + catalogue of selectable models).
 * Geometry is not quantized or meshopt-compressed, so skinning stays exact and no decoder is needed.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const require = createRequire(path.join(ROOT, "tools/assets/optimize/package.json"));
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { prune, dedup, textureCompress } = require("@gltf-transform/functions");
const sharp = require("sharp");

const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "characters.source.json"), "utf8"));
const SRC = path.join(HERE, "source/meshy");
const OUT = path.join(ROOT, "web/public/models/characters");
const MANIFEST = path.join(OUT, "characters.json");

/** Mixamo → VRM humanoid bone names (the office animation clips target VRM humanoid names). */
export const MIXAMO_TO_HUMANOID = {
  Hips: "hips", Spine: "spine", Spine1: "chest", Spine2: "upperChest", Neck: "neck", Head: "head",
  LeftShoulder: "leftShoulder", LeftArm: "leftUpperArm", LeftForeArm: "leftLowerArm", LeftHand: "leftHand",
  RightShoulder: "rightShoulder", RightArm: "rightUpperArm", RightForeArm: "rightLowerArm", RightHand: "rightHand",
  LeftUpLeg: "leftUpperLeg", LeftLeg: "leftLowerLeg", LeftFoot: "leftFoot", LeftToeBase: "leftToes",
  RightUpLeg: "rightUpperLeg", RightLeg: "rightLowerLeg", RightFoot: "rightFoot", RightToeBase: "rightToes",
};
const REQUIRED = ["Hips", "Spine", "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"];

/** Pixels that belong to no UV island: pure black in the metal-roughness map. */
async function gapMask(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const gap = new Uint8Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) if (data[i * 3] <= 2 && data[i * 3 + 1] <= 2 && data[i * 3 + 2] <= 2) (gap[i] = 1), count++;
  return count ? { gap, width: info.width, height: info.height, gapFraction: count / n } : null;
}

/** Fills gap pixels with the colour of the nearest island pixel (multi-source BFS, 4-neighbourhood). */
async function padIslands(png, mask) {
  const img = sharp(png).removeAlpha();
  const meta = await img.metadata();
  const raw = await img.resize(mask.width, mask.height, { fit: "fill" }).raw().toBuffer();
  const { width: W, height: H, gap } = mask;
  const filled = Uint8Array.from(gap, (g) => 1 - g);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  for (let i = 0; i < W * H; i++) if (filled[i]) queue[tail++] = i;
  while (head < tail) {
    const i = queue[head++];
    const x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j < 0 || filled[j]) continue;
      filled[j] = 1;
      raw[j * 3] = raw[i * 3];
      raw[j * 3 + 1] = raw[i * 3 + 1];
      raw[j * 3 + 2] = raw[i * 3 + 2];
      queue[tail++] = j;
    }
  }
  let out = sharp(raw, { raw: { width: W, height: H, channels: 3 } });
  if (meta.width !== W || meta.height !== H) out = out.resize(meta.width, meta.height, { fit: "fill" });
  return new Uint8Array(await out.png().toBuffer());
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const only = process.argv[2];
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : { roles: {} };
manifest.models ??= {};
// ids are authoritative from characters.source.json: drop catalogue entries that no longer exist
if (!only) for (const id of Object.keys(manifest.models)) if (!cfg.characters.some((c) => c.id === id)) delete manifest.models[id];

for (const c of cfg.characters) {
  if (only && c.id !== only) continue;
  const src = path.join(SRC, c.source);
  if (!fs.existsSync(src)) {
    console.error(`✗ ${c.id}: missing source ${src}`);
    process.exitCode = 1;
    continue;
  }
  const doc = await io.read(src);
  const root = doc.getRoot();
  const anims = root.listAnimations().length;
  for (const a of root.listAnimations()) a.dispose();

  // skeleton validation
  const skins = root.listSkins();
  if (skins.length !== 1) throw new Error(`${c.id}: expected 1 skin, found ${skins.length}`);
  const boneNames = skins[0].listJoints().map((j) => j.getName().replace(/^mixamorig:/, ""));
  const missing = REQUIRED.filter((b) => !boneNames.includes(b));
  if (missing.length) throw new Error(`${c.id}: missing humanoid bones ${missing.join(", ")}`);

  // UV-island edge padding. Generated atlases have black gaps between islands; mipmapped sampling
  // blended those gaps in (roughness 0 = mirror-like), which showed as white streaks along seams.
  let padded = 0;
  for (const m of root.listMaterials()) {
    const mrTex = m.getMetallicRoughnessTexture();
    if (!mrTex) continue;
    const mask = await gapMask(mrTex.getImage());
    if (!mask) continue;
    for (const t of [m.getBaseColorTexture(), m.getNormalTexture(), mrTex]) {
      if (!t) continue;
      t.setImage(await padIslands(t.getImage(), mask));
      t.setMimeType("image/png");
    }
    padded = mask.gapFraction;
  }

  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [2048, 2048], quality: 90, slots: /^(baseColor|normal|emissive|occlusion)/ }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], quality: 85, slots: /^metallicRoughness/ }),
  );

  let tris = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3;
  const textures = root.listTextures().map((t) => {
    const s = t.getSize();
    return { mime: t.getMimeType(), size: s ? `${s[0]}x${s[1]}` : "?", kb: Math.round(t.getImage().byteLength / 1024) };
  });

  const dir = path.join(OUT, c.id);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${c.id}.glb`);
  await io.write(out, doc);
  const bytes = fs.statSync(out).size;

  const url = `/models/characters/${c.id}/${c.id}.glb`;
  manifest.models[c.id] = {
    url,
    gender: c.gender,
    height: c.height,
    skeleton: cfg.skeleton,
    summary: c.summary,
    triangles: Math.round(tris),
    textures,
    bytes,
    source: cfg.generator,
    license: "Generated by the owner with Meshy AI; usage rights follow the owner's Meshy plan terms (see docs/CHARACTER_ASSET_REPORT.md).",
  };
  if (c.owner) manifest.owner = { modelId: c.id, model: url, height: c.height };
  if (c.role) {
    const slot = manifest.roles[c.role] ?? {};
    manifest.roles[c.role] = { ...slot, model: url, modelId: c.id, height: c.height, gender: c.gender };
  }
  console.log(`  ${c.id}: padded ${(padded * 100).toFixed(1)}% gap pixels`);
  console.log(`✓ ${c.id.padEnd(18)} ${(bytes / 1048576).toFixed(1)} MB  ${Math.round(tris)} tris  ${textures.map((t) => `${t.size} ${t.mime.split("/")[1]} ${t.kb}KB`).join(", ")}  (removed ${anims} animations)`);
}

manifest._doc = "Employee character slots. roles.<role>.model is the default model for that role (any VRM 1.0 or Mixamo-rigged GLB); models lists every selectable character. The pixiv base VRM remains as fallback.";
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`manifest → ${path.relative(ROOT, MANIFEST)}`);
