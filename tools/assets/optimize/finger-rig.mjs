// Finger rig: adds 3-joint fingers + thumb (Mixamo names, mapped to VRM humanoid finger bones in vrm.ts) to the
// employee GLBs, which ship with a 24-bone body rig and no finger bones. Blender is not available here, so the rig
// and skin weights are generated procedurally from the mesh:
//   1. hand vertices (skinned to the Hand joint) are expressed along the forearm→hand axis (t) and the palm plane;
//   2. above the knuckle line the fingers are separate mesh islands → connected components give one finger each
//      (the shortest one at a lateral extreme is the thumb); fused fingers are split by lateral position;
//   3. joints are placed along each finger's principal axis (proximal at the knuckle, intermediate ~45 %, distal
//      ~75 % of its length) with the hand's rest orientation, so world-aligned clip deltas curl them correctly;
//   4. the Hand weight of each finger vertex is re-distributed to its finger segment, blended across each joint.
// Originals are copied to <role>/original/<role>.glb before the rigged file replaces <role>/<role>.glb.
// Usage: node tools/assets/optimize/finger-rig.mjs [role ...]   (default: every role in characters.json)
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { mat4, vec3 } from "./glm.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CHAR = path.join(ROOT, "web/public/models/characters");
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const FINGERS = ["Index", "Middle", "Ring", "Pinky"];
const roles = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JSON.parse(fs.readFileSync(path.join(CHAR, "characters.json"), "utf8")).models ?? {});
const report = [];

for (const role of roles) {
  const file = path.join(CHAR, role, `${role}.glb`), backup = path.join(CHAR, role, "original", `${role}.glb`);
  if (!fs.existsSync(file)) { console.warn(`skip ${role}: no ${file}`); continue; }
  if (!fs.existsSync(backup)) { fs.mkdirSync(path.dirname(backup), { recursive: true }); fs.copyFileSync(file, backup); }
  const doc = await io.read(backup); // always rig from the untouched original (idempotent re-runs)
  const skin = doc.getRoot().listSkins()[0];
  if (!skin) { console.warn(`skip ${role}: no skin`); continue; }
  if (skin.listJoints().some((j) => /Hand(Index|Thumb)1$/.test(j.getName()))) { console.warn(`skip ${role}: already has fingers`); continue; }
  const out = { role, hands: {} };
  for (const side of ["Left", "Right"]) out.hands[side] = rigHand(doc, skin, side);
  await io.write(file, doc);
  out.bytes = fs.statSync(file).size;
  report.push(out);
  console.log(`${role}: ${Object.entries(out.hands).map(([s, h]) => `${s} ${h.fingers} chains, thumb ${h.thumbVerts}, fingers ${h.fingerVerts.join("/")}`).join(" | ")}`);
}
const reportFile = path.join(CHAR, "finger-rig.json");
const prev = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, "utf8")).report ?? [] : [];
const merged = [...prev.filter((r) => !report.some((x) => x.role === r.role)), ...report].sort((x, y) => x.role.localeCompare(y.role));
fs.writeFileSync(reportFile, JSON.stringify({ generatedBy: "tools/assets/optimize/finger-rig.mjs", note: "Procedural finger joints + skin weights; originals in <role>/original/", report: merged }, null, 2) + "\n");

function rigHand(doc, skin, side) {
  const joints = skin.listJoints();
  const find = (re) => joints.findIndex((j) => re.test(j.getName()));
  const hi = find(new RegExp(`${side}Hand$`)), fi = find(new RegExp(`${side}ForeArm$`));
  if (hi < 0 || fi < 0) throw new Error(`${side} hand/forearm not found`);
  const ibmAcc = skin.getInverseBindMatrices();
  const ibm = (i) => mat4.clone(ibmAcc.getElement(i, new Array(16).fill(0)));
  const bindPos = (i) => { const m = mat4.invert(mat4.create(), ibm(i)); return vec3.fromValues(m[12], m[13], m[14]); };
  const H = bindPos(hi), F = bindPos(fi);
  const a = vec3.normalize(vec3.create(), vec3.sub(vec3.create(), H, F));

  // Collect hand vertices (bind space) across all skinned primitives.
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).filter((p) => p.getAttribute("JOINTS_0"));
  const verts = []; // {p, prim, i, wh}
  for (const prim of prims) {
    const P = prim.getAttribute("POSITION"), J = prim.getAttribute("JOINTS_0"), W = prim.getAttribute("WEIGHTS_0");
    const j = [0, 0, 0, 0], w = [0, 0, 0, 0], p = [0, 0, 0];
    for (let i = 0; i < P.getCount(); i++) {
      J.getElement(i, j); W.getElement(i, w);
      let wh = 0; for (let k = 0; k < 4; k++) if (j[k] === hi) wh += w[k];
      if (wh < 0.2) continue;
      P.getElement(i, p);
      const d = vec3.sub(vec3.create(), p, H);
      verts.push({ p: vec3.fromValues(...p), prim, i, wh, t: vec3.dot(d, a) });
    }
  }
  const handVerts = verts.filter((v) => v.t > -0.01);
  const T = Math.max(...handVerts.map((v) => v.t));
  // Palm plane axes by PCA of the hand vertices projected perpendicular to a.
  const perp = handVerts.map((v) => { const d = vec3.sub(vec3.create(), v.p, H); vec3.scaleAndAdd(d, d, a, -v.t); return d; });
  const ref = Math.abs(a[1]) < 0.9 ? vec3.fromValues(0, 1, 0) : vec3.fromValues(1, 0, 0);
  const e1 = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), a, ref)), e2 = vec3.cross(vec3.create(), a, e1);
  let sxx = 0, sxy = 0, syy = 0;
  for (const d of perp) { const x = vec3.dot(d, e1), y = vec3.dot(d, e2); sxx += x * x; sxy += x * y; syy += y * y; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const u = vec3.normalize(vec3.create(), vec3.add(vec3.create(), vec3.scale(vec3.create(), e1, Math.cos(ang)), vec3.scale(vec3.create(), e2, Math.sin(ang))));
  for (const v of handVerts) { const d = vec3.sub(vec3.create(), v.p, H); v.u = vec3.dot(d, u); }

  // ── Anatomical segmentation (robust on decimated meshes where fingers touch) ──
  // Knuckle (MCP) line at ~52 % of the wrist→fingertip length. The thumb is the group of vertices that sticks out
  // to the "forward" side of the palm (character faces +Z in bind space) in the lower part of the hand.
  const KN = 0.52 * T;
  const fwd = vec3.dot(u, [0, 0, 1]) >= 0 ? 1 : -1; // u sign pointing towards the thumb (palm-down T-pose)
  for (const v of handVerts) v.uf = v.u * fwd;
  const palmBand = handVerts.filter((v) => v.t > 0.08 * T && v.t < KN * 0.9);
  const palmUs = palmBand.map((v) => v.uf).sort((x, y) => x - y);
  const q = (arr, f) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(f * (arr.length - 1))))];
  const palmMid = q(palmUs, 0.5), palmHalf = (q(palmUs, 0.9) - q(palmUs, 0.1)) / 2;
  // Thumb: forward of the palm's central band, below the fingertips zone.
  const isThumb = (v) => v.t > 0.12 * T && v.t < 0.8 * T && v.uf > palmMid + palmHalf * 0.55 && (v.t < KN || v.uf > palmMid + palmHalf * 1.05);
  const thumb = handVerts.filter(isThumb);
  // Fingers: beyond the knuckle line, minus the thumb; 4 lateral clusters (1-D k-means on the clear finger zone).
  const fingerZone = handVerts.filter((v) => v.t > KN - 0.06 * T && !isThumb(v));
  const clear = fingerZone.filter((v) => v.t > KN + 0.18 * (T - KN));
  const us = clear.map((v) => v.uf).sort((x, y) => x - y);
  let centers = [0.125, 0.375, 0.625, 0.875].map((f) => q(us, f));
  for (let it = 0; it < 25; it++) {
    const acc = centers.map(() => [0, 0]);
    for (const x of us) { let b = 0; for (let k = 1; k < 4; k++) if (Math.abs(x - centers[k]) < Math.abs(x - centers[b])) b = k; acc[b][0] += x; acc[b][1]++; }
    centers = centers.map((c, k) => (acc[k][1] ? acc[k][0] / acc[k][1] : c));
  }
  centers.sort((x, y) => y - x); // highest uf (next to the thumb) = index … lowest = pinky
  const groups = centers.map(() => []);
  for (const v of fingerZone) { let b = 0; for (let k = 1; k < 4; k++) if (Math.abs(v.uf - centers[k]) < Math.abs(v.uf - centers[b])) b = k; groups[b].push(v); }
  const fingers = groups;
  const fallback = false, cut = KN;

  // Hand node world matrix and bind→world transform G (rest = bind).
  const handNode = joints[hi];
  const Wh = mat4.clone(handNode.getWorldMatrix());
  const G = mat4.multiply(mat4.create(), Wh, ibm(hi));
  const newJoints = [], ibms = [];
  const addJoint = (name, parentNode, parentWorld, bindPoint) => {
    const world = vec3.transformMat4(vec3.create(), bindPoint, G);
    const local = vec3.transformMat4(vec3.create(), world, mat4.invert(mat4.create(), parentWorld));
    // Children keep the hand's orientation: local rotation identity, translation only.
    const node = doc.createNode(name).setTranslation([local[0], local[1], local[2]]);
    parentNode.addChild(node);
    const W = mat4.multiply(mat4.create(), parentWorld, mat4.fromTranslation(mat4.create(), local));
    newJoints.push(node);
    ibms.push(mat4.multiply(mat4.create(), mat4.invert(mat4.create(), W), G));
    return { node, W, index: joints.length + newJoints.length - 1 };
  };

  const segments = [];
  const chain = (name, comp, thumbChain) => {
    if (comp.length < 4) return;
    // Station positions: centroid of the group's vertices in a slab around each target t (fingers follow the
    // hand axis); the thumb uses its own principal axis.
    const c = centroid(comp.map((v) => v.p));
    let axis = thumbChain ? principal(comp.map((v) => v.p), c) : vec3.clone(a);
    if (thumbChain) { const out = vec3.sub(vec3.create(), c, H); if (vec3.dot(axis, out) < 0) vec3.negate(axis, axis); }
    const s = comp.map((v) => vec3.dot(vec3.sub(vec3.create(), v.p, H), axis));
    const sMax = q([...s].sort((x, y) => x - y), 0.98);
    const base = thumbChain ? q([...s].sort((x, y) => x - y), 0.03) : vec3.dot(vec3.scaleAndAdd(vec3.create(), H, a, KN), axis) - vec3.dot(H, axis);
    const L = sMax - base;
    const stationAt = (f) => {
      const target = base + f * L, near = comp.filter((_, k) => Math.abs(s[k] - target) < L * 0.1);
      const m = near.length ? centroid(near.map((v) => v.p)) : c;
      // project the slab centroid onto the station plane
      const d = vec3.dot(vec3.sub(vec3.create(), m, H), axis) - target;
      return vec3.scaleAndAdd(vec3.create(), m, axis, -d);
    };
    const stations = thumbChain ? [0, 0.4, 0.7] : [0, 0.45, 0.74];
    let parent = handNode, parentW = Wh;
    const js = [];
    stations.forEach((f, k) => {
      const j = addJoint(`mixamorig:${side}Hand${name}${k + 1}`, parent, parentW, stationAt(f));
      js.push({ ...j, s: base + f * L });
      parent = j.node; parentW = j.W;
    });
    segments.push({ comp: new Set(comp), js, axis, L, thumb: thumbChain, s: new Map(comp.map((v, k) => [v, s[k]])) });
  };
  chain("Thumb", thumb, true);
  fingers.forEach((comp, k) => chain(FINGERS[k], comp, false));

  // Register joints + inverse bind matrices on the skin.
  const ibmArr = Array.from(ibmAcc.getArray());
  for (let k = 0; k < newJoints.length; k++) { skin.addJoint(newJoints[k]); ibmArr.push(...ibms[k]); }
  ibmAcc.setArray(new Float32Array(ibmArr));

  // Weights: hand → proximal → intermediate → distal, linear blends (±6 % of the finger length) around each joint.
  const assign = (v) => {
    for (const seg of segments) {
      if (!seg.comp.has(v)) continue;
      const s = seg.s.get(v), [j1, j2, j3] = seg.js, blend = seg.L * 0.06;
      const mix = (x, a0, b0) => Math.min(1, Math.max(0, (x - a0) / (b0 - a0)));
      const wProx = mix(s, j1.s - blend * (seg.thumb ? 2 : 1), j1.s + blend);
      const wInt = mix(s, j2.s - blend, j2.s + blend), wDist = mix(s, j3.s - blend, j3.s + blend);
      return [[null, 1 - wProx], [j1.index, wProx * (1 - wInt)], [j2.index, wInt * (1 - wDist)], [j3.index, wDist]];
    }
    return null;
  };
  let rigged = 0;
  const jv = [0, 0, 0, 0], wv = [0, 0, 0, 0];
  for (const v of handVerts) {
    const parts = assign(v);
    if (!parts) continue;
    const J = v.prim.getAttribute("JOINTS_0"), W = v.prim.getAttribute("WEIGHTS_0");
    J.getElement(v.i, jv); W.getElement(v.i, wv);
    const m = new Map();
    for (let k = 0; k < 4; k++) if (wv[k] > 0) m.set(jv[k], (m.get(jv[k]) ?? 0) + wv[k]);
    const wh = m.get(hi) ?? 0; m.delete(hi);
    for (const [jIdx, w] of parts) { const id = jIdx ?? hi; if (w > 1e-4) m.set(id, (m.get(id) ?? 0) + wh * w); }
    const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    for (let k = 0; k < 4; k++) { jv[k] = top[k]?.[0] ?? 0; wv[k] = (top[k]?.[1] ?? 0) / sum; }
    ensureJointCapacity(J, joints.length + newJoints.length);
    v.prim.getAttribute("JOINTS_0").setElement(v.i, jv);
    W.setElement(v.i, wv);
    rigged++;
  }
  return { fingers: segments.length, verts: rigged, thumbVerts: thumb.length, fingerVerts: fingers.map((f) => f.length), knuckle: +(cut / T).toFixed(2) };
}

/** UNSIGNED_BYTE joint indices hold up to 255 joints; widen to UNSIGNED_SHORT if ever needed. */
function ensureJointCapacity(acc, count) {
  if (count <= 255) return;
  const arr = acc.getArray();
  if (arr instanceof Uint16Array || arr instanceof Uint32Array) return;
  acc.setArray(Uint16Array.from(arr));
}
function centroid(ps) { const c = vec3.create(); for (const p of ps) vec3.add(c, c, p); return vec3.scale(c, c, 1 / ps.length); }
function principal(ps, c) {
  // power iteration on the 3×3 covariance
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of ps) { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) cov[r * 3 + k] += d[r] * d[k]; }
  let v = [1, 0.3, 0.2];
  for (let it = 0; it < 40; it++) { const n = [0, 1, 2].map((r) => cov[r * 3] * v[0] + cov[r * 3 + 1] * v[1] + cov[r * 3 + 2] * v[2]); const l = Math.hypot(...n) || 1; v = n.map((x) => x / l); }
  return vec3.fromValues(...v);
}
function mean(xs) { return xs.reduce((a, b) => a + b, 0) / xs.length; }
function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
function spread(c) { const us = c.map((v) => v.u); return Math.max(...us) - Math.min(...us); }
