/**
 * Navigation grid ("navmesh" on a 0.2 m grid) built from the live layout:
 *   - walls from deriveWalls() (door openings stay walkable),
 *   - blocking furniture footprints, inflated by the agent radius,
 * plus A* (8-neighbour, octile heuristic), line-of-sight path smoothing and dynamic obstacles
 * (other characters). Rebuilt whenever the floor layout changes (Build Mode edits included).
 */
import type { Floor, FurnitureAsset } from "@/types/api";
import { deriveWalls, spans, WALL_T } from "./walls";
import { blocks, footprint } from "./placement";

export const CELL = 0.2;
export const AGENT_RADIUS = 0.22;

export type NavGrid = { cols: number; rows: number; x0: number; z0: number; blocked: Uint8Array };
export type Vec2 = [number, number];

const idx = (g: NavGrid, c: number, r: number) => r * g.cols + c;
export const cellOf = (g: NavGrid, x: number, z: number): Vec2 => [Math.floor((x - g.x0) / CELL), Math.floor((z - g.z0) / CELL)];
export const centerOf = (g: NavGrid, c: number, r: number): Vec2 => [g.x0 + (c + 0.5) * CELL, g.z0 + (r + 0.5) * CELL];
const inside = (g: NavGrid, c: number, r: number) => c >= 0 && r >= 0 && c < g.cols && r < g.rows;

function distToSegment(px: number, pz: number, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2));
  return { d: Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz)), t, len: Math.sqrt(len2) };
}

export function buildNavGrid(floor: Floor, assets: Map<string, FurnitureAsset>, ignoreObjectIds: Set<string> = new Set()): NavGrid {
  const W = floor.width, D = floor.depth;
  const g: NavGrid = { cols: Math.ceil(W / CELL), rows: Math.ceil(D / CELL), x0: -W / 2, z0: -D / 2, blocked: new Uint8Array(Math.ceil(W / CELL) * Math.ceil(D / CELL)) };
  const walls = deriveWalls(floor);
  const segs = [
    ...walls.exterior.map((w) => ({ from: w.from, to: w.to, doors: [] as { at: number; width: number }[] })),
    ...walls.interior.map((w) => ({ from: w.from, to: w.to, doors: w.doors })),
  ];
  const reach = WALL_T / 2 + AGENT_RADIUS;
  for (const s of segs) {
    const len = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const solid = spans(len, s.doors).map(([a, b]) => [(a + len / 2) / len, (b + len / 2) / len] as const);
    const minX = Math.min(s.from[0], s.to[0]) - reach, maxX = Math.max(s.from[0], s.to[0]) + reach;
    const minZ = Math.min(s.from[1], s.to[1]) - reach, maxZ = Math.max(s.from[1], s.to[1]) + reach;
    const [c0, r0] = cellOf(g, minX, minZ), [c1, r1] = cellOf(g, maxX, maxZ);
    for (let r = Math.max(0, r0); r <= Math.min(g.rows - 1, r1); r++)
      for (let c = Math.max(0, c0); c <= Math.min(g.cols - 1, c1); c++) {
        const [x, z] = centerOf(g, c, r);
        const { d, t } = distToSegment(x, z, s.from, s.to);
        if (d > reach) continue;
        // inside a door opening (shrunk by the agent radius) → walkable
        const pad = AGENT_RADIUS / len;
        if (s.doors.length && !solid.some(([a, b]) => t >= a - pad && t <= b + pad)) continue;
        g.blocked[idx(g, c, r)] = 1;
      }
  }
  for (const o of floor.objects) {
    if (ignoreObjectIds.has(o.id)) continue;
    const a = assets.get(o.assetId);
    if (!blocks(a) || o.y > 0.3) continue;
    const f = footprint(o.x, o.z, o.rotationY, a!.width, a!.depth, o.scale);
    const [c0, r0] = cellOf(g, f.minX - AGENT_RADIUS, f.minZ - AGENT_RADIUS), [c1, r1] = cellOf(g, f.maxX + AGENT_RADIUS, f.maxZ + AGENT_RADIUS);
    for (let r = Math.max(0, r0); r <= Math.min(g.rows - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(g.cols - 1, c1); c++) g.blocked[idx(g, c, r)] = 1;
  }
  return g;
}

/**
 * Nearest walkable cell to a point (spiral search). NOTE: returns grid **cell indices** [col, row],
 * not world coordinates — use `centerOf(g, col, row)` to get the floor-local position.
 */
export function nearestFree(g: NavGrid, x: number, z: number, extra?: Set<number>): Vec2 | null {
  const [c, r] = cellOf(g, x, z);
  for (let rad = 0; rad < 25; rad++)
    for (let dr = -rad; dr <= rad; dr++)
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
        const cc = c + dc, rr = r + dr;
        if (inside(g, cc, rr) && !g.blocked[idx(g, cc, rr)] && !extra?.has(idx(g, cc, rr))) return [cc, rr];
      }
  return null;
}

function lineFree(g: NavGrid, a: Vec2, b: Vec2, extra?: Set<number>) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
  for (let i = 0; i <= steps; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / steps, z = a[1] + ((b[1] - a[1]) * i) / steps;
    const [c, r] = cellOf(g, x, z);
    if (!inside(g, c, r) || g.blocked[idx(g, c, r)] || extra?.has(idx(g, c, r))) return false;
  }
  return true;
}

/**
 * A* from world point to world point. The goal may sit inside a blocked footprint (a seat at a
 * desk): we path to the nearest walkable cell and append the exact goal. Returns null if unreachable.
 */
export function findPath(g: NavGrid, from: Vec2, to: Vec2, dynamic?: Set<number>): Vec2[] | null {
  const s = nearestFree(g, from[0], from[1]);
  const t = nearestFree(g, to[0], to[1], dynamic);
  if (!s || !t) return null;
  const start = idx(g, s[0], s[1]), goal = idx(g, t[0], t[1]);
  const open = new MinHeap();
  const gScore = new Float32Array(g.cols * g.rows).fill(Infinity);
  const came = new Int32Array(g.cols * g.rows).fill(-1);
  const closed = new Uint8Array(g.cols * g.rows);
  const h = (i: number) => {
    const dx = Math.abs((i % g.cols) - t[0]), dz = Math.abs(Math.floor(i / g.cols) - t[1]);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };
  gScore[start] = 0;
  open.push(start, h(start));
  let expanded = 0;
  while (open.size) {
    const cur = open.pop()!;
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (++expanded > 40000) return null;
    const cc = cur % g.cols, cr = Math.floor(cur / g.cols);
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = cc + dc, nr = cr + dr;
        if (!inside(g, nc, nr)) continue;
        const ni = idx(g, nc, nr);
        if (g.blocked[ni] || (dynamic?.has(ni) && ni !== goal)) continue;
        if (dc && dr && (g.blocked[idx(g, cc + dc, cr)] || g.blocked[idx(g, cc, cr + dr)])) continue; // no corner cutting
        const ng = gScore[cur]! + (dc && dr ? Math.SQRT2 : 1);
        if (ng < gScore[ni]!) {
          gScore[ni] = ng;
          came[ni] = cur;
          open.push(ni, ng + h(ni));
        }
      }
  }
  if (start !== goal && came[goal] === -1) return null;
  const cells: Vec2[] = [];
  for (let i = goal; i !== -1; i = i === start ? -1 : came[i]!) cells.push(centerOf(g, i % g.cols, Math.floor(i / g.cols)));
  cells.reverse();
  // string pulling
  const out: Vec2[] = [from];
  let anchor: Vec2 = from;
  for (let i = 1; i < cells.length; i++) {
    if (!lineFree(g, anchor, cells[i]!, dynamic)) {
      anchor = cells[i - 1]!;
      out.push(anchor);
    }
  }
  // The goal cell centre is only needed as an approach point when the exact target is not directly
  // reachable (e.g. a seat inside a chair's blocked footprint); otherwise it causes a small jog.
  if (!lineFree(g, anchor, to, dynamic)) out.push(cells.at(-1)!);
  out.push(to);
  return out;
}

class MinHeap {
  private k: number[] = [];
  private p: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, pri: number) {
    this.k.push(key);
    this.p.push(pri);
    let i = this.k.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.p[parent]! <= this.p[i]!) break;
      [this.k[parent], this.k[i]] = [this.k[i]!, this.k[parent]!];
      [this.p[parent], this.p[i]] = [this.p[i]!, this.p[parent]!];
      i = parent;
    }
  }
  pop() {
    const top = this.k[0];
    const lk = this.k.pop()!, lp = this.p.pop()!;
    if (this.k.length) {
      this.k[0] = lk;
      this.p[0] = lp;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < this.k.length && this.p[l]! < this.p[m]!) m = l;
        if (r < this.k.length && this.p[r]! < this.p[m]!) m = r;
        if (m === i) break;
        [this.k[m], this.k[i]] = [this.k[i]!, this.k[m]!];
        [this.p[m], this.p[i]] = [this.p[i]!, this.p[m]!];
        i = m;
      }
    }
    return top;
  }
}

/** Validates that every room is reachable from the elevator/stairs core (Build Mode exit check). */
export function validateReachability(floor: Floor, assets: Map<string, FurnitureAsset>) {
  const g = buildNavGrid(floor, assets);
  const core = floor.rooms.find((r) => r.kind === "core") ?? floor.rooms[0];
  if (!core) return { ok: true, unreachable: [] as string[] };
  const unreachable = floor.rooms.filter((r) => r.id !== core.id && !findPath(g, [core.x, core.z + core.depth / 2 - 0.4], [r.x, r.z])).map((r) => r.name);
  return { ok: unreachable.length === 0, unreachable };
}
