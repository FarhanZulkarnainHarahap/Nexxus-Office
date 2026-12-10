// Outfit variant from a Meshy retexture (same UVs as the rigged character, `enable_original_uv`):
//   • takes the retexture's base colour,
//   • keeps the ORIGINAL head so the employee stays recognisable (retexturing otherwise redraws it too):
//     the whole head — face, hair, beard — for characters without a hijab; only the face for hijab characters,
//     so the hijab colour can change with the outfit (Head-weighted triangles rasterised into a UV mask),
//   • writes web/public/models/characters/<slug>/outfits/<id>.webp and registers it in characters.json.
// The office swaps only this texture per day (see web/src/three/characters/outfits.ts) — no re-rig, no new mesh.
// Usage: node tools/assets/optimize/outfit.mjs <slug> <outfit-id> "<Display name>" <retexture.glb>
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";
import { mat4 } from "./glm.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const [slug, id, label, retexPath] = process.argv.slice(2);
const HIJAB = new Set(["hijab-blazer", "hijab-tunic"]);
const keepWholeHead = !HIJAB.has(slug);
if (!slug || !/^[a-z0-9-]+$/.test(id ?? "") || !label || !retexPath) { console.error('usage: node outfit.mjs <slug> <outfit-id> "<name>" <retexture.glb>'); process.exit(1); }
const CHAR = path.join(ROOT, "web/public/models/characters");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const rigged = await io.read(path.join(CHAR, slug, `${slug}.glb`));
const retex = await io.read(retexPath);

const baseTex = rigged.getRoot().listMaterials()[0].getBaseColorTexture();
const newTex = retex.getRoot().listMaterials()[0].getBaseColorTexture();
const meta = await sharp(Buffer.from(baseTex.getImage())).metadata();
const W = meta.width, H = meta.height;
const base = await sharp(Buffer.from(baseTex.getImage())).ensureAlpha().raw().toBuffer();
const next = await sharp(Buffer.from(newTex.getImage())).resize(W, H).ensureAlpha().raw().toBuffer();

// Face mask from geometry (bind space).
const skin = rigged.getRoot().listSkins()[0];
const joints = skin.listJoints();
const headIdx = joints.findIndex((j) => /Head$/.test(j.getName()));
const ibm = skin.getInverseBindMatrices();
const hm = mat4.invert(mat4.create(), ibm.getElement(headIdx, new Array(16).fill(0)));
const head = [hm[12], hm[13], hm[14]];
const prim = rigged.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute("POSITION"), UV = prim.getAttribute("TEXCOORD_0"), J = prim.getAttribute("JOINTS_0"), Wt = prim.getAttribute("WEIGHTS_0"), idx = prim.getIndices();
// Head size from the head-weighted vertices: the face is the front-centre of that cloud.
const hv = [];
const p = [0, 0, 0], j = [0, 0, 0, 0], w = [0, 0, 0, 0];
const isFaceVert = new Uint8Array(P.getCount());
for (let i = 0; i < P.getCount(); i++) {
  J.getElement(i, j); Wt.getElement(i, w);
  let wh = 0; for (let k = 0; k < 4; k++) if (j[k] === headIdx) wh += w[k];
  if (wh < (keepWholeHead ? 0.45 : 0.6)) continue;
  P.getElement(i, p); hv.push([i, p[0], p[1], p[2]]);
}
const minY = Math.min(...hv.map((v) => v[2])), maxY = Math.max(...hv.map((v) => v[2])), maxZ = Math.max(...hv.map((v) => v[3]));
const hh = maxY - minY;
for (const [i, x, y, z] of hv) {
  // front slab of the head, between chin and brow, narrower than the head (hijab/hair frame the sides)
  if (keepWholeHead || (z > maxZ - hh * 0.32 && y > head[1] - hh * 0.12 && y < head[1] + hh * 0.62 && Math.abs(x - head[0]) < hh * 0.36)) isFaceVert[i] = 1;
}
const mask = new Uint8Array(W * H);
const uv = [0, 0];
const tri = (a, b, c) => {
  const pts = [a, b, c].map((k) => { UV.getElement(k, uv); return [uv[0] * W, uv[1] * H]; });
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0])))), x1 = Math.min(W - 1, Math.ceil(Math.max(...pts.map((q) => q[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1])))), y1 = Math.min(H - 1, Math.ceil(Math.max(...pts.map((q) => q[1]))));
  const [A, B, C] = pts, area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
  if (Math.abs(area) < 1e-9) return;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((B[0] - px) * (C[1] - py) - (C[0] - px) * (B[1] - py)) / area;
    const w1 = ((C[0] - px) * (A[1] - py) - (A[0] - px) * (C[1] - py)) / area;
    if (w0 >= -0.02 && w1 >= -0.02 && 1 - w0 - w1 >= -0.02) mask[y * W + x] = 255;
  }
};
let faceTris = 0;
for (let f = 0; f < idx.getCount(); f += 3) {
  const a = idx.getScalar(f), b = idx.getScalar(f + 1), c = idx.getScalar(f + 2);
  if (isFaceVert[a] && isFaceVert[b] && isFaceVert[c]) { tri(a, b, c); faceTris++; }
}
// Feather the mask edge (blur) so the seam between original face and new outfit is invisible.
// extractChannel(0): sharp's blur would otherwise return a 3-channel buffer and misalign the per-pixel mask.
const soft = await sharp(Buffer.from(mask), { raw: { width: W, height: H, channels: 1 } }).blur(3).extractChannel(0).raw().toBuffer();
if (soft.length !== W * H) throw new Error(`mask buffer has ${soft.length / (W * H)} channels`);
const out = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const m = soft[i] / 255;
  for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(base[i * 4 + k] * m + next[i * 4 + k] * (1 - m));
  out[i * 4 + 3] = 255;
}
const dir = path.join(CHAR, slug, "outfits");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${id}.webp`);
await sharp(out, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 88 }).toFile(file);
await sharp(Buffer.from(mask), { raw: { width: W, height: H, channels: 1 } }).resize(512).png().toFile(path.join(dir, `${id}.facemask.png`));

const manifestPath = path.join(CHAR, "characters.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const entry = manifest.models?.[slug];
if (!entry) throw new Error(`characters.json has no model "${slug}"`);
entry.outfits = [...(entry.outfits ?? []).filter((o) => o.id !== id), { id, name: label, url: `/models/characters/${slug}/outfits/${id}.webp` }];
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`${slug}/${id}: ${faceTris} ${keepWholeHead ? "head" : "face"} triangles kept, ${(fs.statSync(file).size / 1024).toFixed(0)} KB → ${path.relative(ROOT, file)}`);
