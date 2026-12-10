// Minimal column-major mat4/vec3 helpers (gl-matrix-compatible subset) on top of three.js — avoids a new dependency.
import * as THREE from "../../../web/node_modules/three/build/three.module.js";
const M = (a) => new THREE.Matrix4().fromArray(a);
export const mat4 = {
  create: () => M(new Array(16).fill(0)).identity().toArray(),
  clone: (a) => Array.from(a),
  invert: (out, a) => { const r = M(a).invert().toArray(); for (let i = 0; i < 16; i++) out[i] = r[i]; return out; },
  multiply: (out, a, b) => { const r = new THREE.Matrix4().multiplyMatrices(M(a), M(b)).toArray(); for (let i = 0; i < 16; i++) out[i] = r[i]; return out; },
  fromTranslation: (out, v) => { const r = new THREE.Matrix4().makeTranslation(v[0], v[1], v[2]).toArray(); for (let i = 0; i < 16; i++) out[i] = r[i]; return out; },
};
export const vec3 = {
  create: () => [0, 0, 0],
  fromValues: (x, y, z) => [x, y, z],
  clone: (a) => [a[0], a[1], a[2]],
  sub: (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  add: (o, a, b) => { o[0] = a[0] + b[0]; o[1] = a[1] + b[1]; o[2] = a[2] + b[2]; return o; },
  scale: (o, a, s) => { o[0] = a[0] * s; o[1] = a[1] * s; o[2] = a[2] * s; return o; },
  scaleAndAdd: (o, a, b, s) => { o[0] = a[0] + b[0] * s; o[1] = a[1] + b[1] * s; o[2] = a[2] + b[2] * s; return o; },
  negate: (o, a) => { o[0] = -a[0]; o[1] = -a[1]; o[2] = -a[2]; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  length: (a) => Math.hypot(a[0], a[1], a[2]),
  normalize: (o, a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; },
  cross: (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; },
  transformMat4: (o, a, m) => { const w = m[3] * a[0] + m[7] * a[1] + m[11] * a[2] + m[15] || 1; const x = (m[0] * a[0] + m[4] * a[1] + m[8] * a[2] + m[12]) / w, y = (m[1] * a[0] + m[5] * a[1] + m[9] * a[2] + m[13]) / w, z = (m[2] * a[0] + m[6] * a[1] + m[10] * a[2] + m[14]) / w; o[0] = x; o[1] = y; o[2] = z; return o; },
};
