import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Static batching helpers: architecture is described as (material key, box, transform) parts and
 * merged into ONE BufferGeometry per material — a whole floor of mullions, frames and glass
 * becomes a handful of draw calls instead of hundreds.
 */
export type Part = { mat: string; geo: THREE.BufferGeometry };

const tmp = new THREE.Matrix4();

/** Box part. `uvMeters` → world-scaled box UVs (tiling textures keep real size). */
export function boxPart(mat: string, size: [number, number, number], pos: [number, number, number], parent?: THREE.Matrix4, uvMeters?: number): Part {
  const [w, h, d] = size;
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvMeters) {
    const uv = g.attributes.uv as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const [a, b] = nx > 0.5 ? [p.getZ(i), p.getY(i)] : ny > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv.setXY(i, a / uvMeters, b / uvMeters);
    }
  }
  tmp.makeTranslation(pos[0], pos[1], pos[2]);
  if (parent) tmp.premultiply(parent);
  g.applyMatrix4(tmp);
  return { mat, geo: g };
}

/** Transform placing a wall-local frame (x along the wall, z across) at a 2D segment. */
export function wallMatrix(from: [number, number], to: [number, number]) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mid = new THREE.Vector3((from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2);
  return new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle), new THREE.Vector3(1, 1, 1));
}

export function mergeParts(parts: Part[]): [string, THREE.BufferGeometry][] {
  const by = new Map<string, THREE.BufferGeometry[]>();
  for (const p of parts) {
    const list = by.get(p.mat) ?? [];
    list.push(p.geo);
    by.set(p.mat, list);
  }
  const out: [string, THREE.BufferGeometry][] = [];
  for (const [mat, geos] of by) {
    const merged = mergeGeometries(geos, false);
    if (merged) {
      merged.computeBoundingSphere();
      out.push([mat, merged]);
    }
    geos.forEach((g) => g.dispose());
  }
  return out;
}
