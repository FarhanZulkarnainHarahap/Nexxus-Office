import type { Floor, FurnitureAsset, OfficeObject } from "@/types/api";

export type AABB = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Axis-aligned footprint of an object (rotation snapped to 90° steps). Mirrors the API check. */
export function footprint(x: number, z: number, rotationY: number, w: number, d: number, scale = 1): AABB {
  const quarter = Math.abs(Math.round(rotationY / (Math.PI / 2))) % 2 === 1;
  const hw = ((quarter ? d : w) * scale) / 2;
  const hd = ((quarter ? w : d) * scale) / 2;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}

const overlap = (a: AABB, b: AABB, eps = 0.02) => a.minX < b.maxX - eps && a.maxX > b.minX + eps && a.minZ < b.maxZ - eps && a.maxZ > b.minZ + eps;

export const snap = (v: number, step = 0.25) => Math.round(v / step) * step;

/** Floor-standing items that block other floor-standing items. */
export function blocks(a: FurnitureAsset | undefined) {
  if (!a) return false;
  if (a.collision?.type === "none") return false;
  if (a.placement && a.placement !== "floor") return false;
  if (a.placementRules?.onSurface) return false;
  return a.category !== "chairs"; // chairs tuck under desks and tables
}

/**
 * Validates a placement. Floor items must stay inside the floor and not intersect other blocking
 * items; surface/wall/ceiling items only need to be inside the floor.
 */
export function validatePlacement(
  candidate: { x: number; z: number; rotationY: number; asset: FurnitureAsset; ignoreId?: string },
  floor: { width: number; depth: number },
  objects: OfficeObject[],
  assets: Map<string, FurnitureAsset>,
): { ok: boolean; reason?: string } {
  const a = candidate.asset;
  const box = footprint(candidate.x, candidate.z, candidate.rotationY, a.width, a.depth);
  const e = 0.01;
  if (box.minX < -floor.width / 2 - e || box.maxX > floor.width / 2 + e || box.minZ < -floor.depth / 2 - e || box.maxZ > floor.depth / 2 + e) return { ok: false, reason: "Outside the floor" };
  if (!blocks(a)) return { ok: true };
  for (const o of objects) {
    if (o.id === candidate.ignoreId) continue;
    const oa = assets.get(o.assetId);
    if (!blocks(oa)) continue;
    if (overlap(box, footprint(o.x, o.z, o.rotationY, oa!.width, oa!.depth, o.scale))) return { ok: false, reason: `Collides with ${oa!.name}` };
  }
  return { ok: true };
}

/** Height of the supporting surface under (x, z) for surface items (desk/table/counter top), or 0. */
export function surfaceHeightAt(x: number, z: number, objects: OfficeObject[], assets: Map<string, FurnitureAsset>) {
  let best = 0;
  for (const o of objects) {
    const a = assets.get(o.assetId);
    if (!a || !/desks|tables|kitchen|storage|sofas/.test(a.category) || a.placement !== "floor") continue;
    const b = footprint(o.x, o.z, o.rotationY, a.width, a.depth, o.scale);
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) best = Math.max(best, a.height * o.scale);
  }
  return best;
}

/**
 * Snaps a wall-mounted item to the nearest wall (exterior or room edge) so its back touches the
 * wall and its front (+Z) faces into the room. Returns position + rotation.
 */
export function snapToWall(x: number, z: number, asset: FurnitureAsset, floor: Floor) {
  const W = floor.width / 2, D = floor.depth / 2;
  type Wall = { axis: "x" | "z"; at: number; normal: 1 | -1 };
  const walls: Wall[] = [
    { axis: "z", at: -D, normal: 1 }, { axis: "z", at: D, normal: -1 },
    { axis: "x", at: -W, normal: 1 }, { axis: "x", at: W, normal: -1 },
  ];
  for (const r of floor.rooms) {
    const x0 = r.x - r.width / 2, x1 = r.x + r.width / 2, z0 = r.z - r.depth / 2, z1 = r.z + r.depth / 2;
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
      walls.push({ axis: "z", at: z0, normal: 1 }, { axis: "z", at: z1, normal: -1 }, { axis: "x", at: x0, normal: 1 }, { axis: "x", at: x1, normal: -1 });
    }
  }
  let best = walls[0]!, bd = Infinity;
  for (const w of walls) {
    const d = Math.abs((w.axis === "z" ? z : x) - w.at);
    if (d < bd) {
      bd = d;
      best = w;
    }
  }
  const off = asset.depth / 2 + 0.08; // wall half-thickness
  if (best.axis === "z") return { x, z: best.at + best.normal * off, rotationY: best.normal === 1 ? 0 : Math.PI };
  return { x: best.at + best.normal * off, z, rotationY: best.normal === 1 ? Math.PI / 2 : -Math.PI / 2 };
}
