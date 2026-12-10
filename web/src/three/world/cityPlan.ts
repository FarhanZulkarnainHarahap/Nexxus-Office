/**
 * Deterministic city layout around the HQ (pure data, no three.js) — metres, y-up, HQ centred on the origin.
 * A road grid with the HQ on the centre block; every other block is filled by a seeded lot generator
 * (towers, mid-rise, shophouses, houses, parks). Decorative only: nothing here touches employee state.
 */
import type { Route } from "./simulation";

export const ROAD_W = 9; // two 3.5 m lanes + markings
export const LANE_OFFSET = 2; // lane centre from the road centre line
export const SIDEWALK = 3;
export const CURB_H = 0.15;
export const CROSSWALK = 3; // zebra depth, placed just outside the junction box
export const STOP_OFFSET = ROAD_W / 2 + CROSSWALK + 0.5; // stop line distance from a junction centre
export const STOREY = 3.3;

export type Rect = { x0: number; z0: number; x1: number; z1: number };
export type FacadeStyle = "glass" | "punched" | "ribbon" | "shop";
export type BuildingSpec = {
  x: number; z: number; w: number; d: number; h: number; floors: number;
  style: FacadeStyle; color: string; roof: "flat" | "pitched"; roofColor: string;
  /** Rooftop plant (AC / water tank) boxes, relative to the roof centre. */
  rooftop: { x: number; z: number; w: number; d: number; h: number }[];
  /** Storefront band on the ground floor (awning colour) or null. */
  storefront: string | null;
};
export type TreeSpec = { x: number; z: number; kind: "round" | "cone"; scale: number; tint: number };
export type PropSpec = { kind: "bench" | "planter" | "bin" | "bollard" | "flag" | "busStop"; x: number; z: number; yaw: number };
export type LampSpec = { x: number; z: number; yaw: number };
export type Junction = { id: number; x: number; z: number; offset: number };
export type ParkingStall = { x: number; z: number; yaw: number; occupied: boolean; tint: number };
export type CityPlan = {
  seed: number;
  extent: number;
  xs: number[];
  zs: number[];
  centre: Rect;
  blocks: (Rect & { kind: "hq" | "built" | "park" })[];
  buildings: BuildingSpec[];
  trees: TreeSpec[];
  lamps: LampSpec[];
  props: PropSpec[];
  junctions: Junction[];
  parking: ParkingStall[];
  /** Closed sidewalk loops for ambient pedestrians. */
  walkLoops: Route[];
  /** Elevated monorail loop (y = MONORAIL_Y). */
  monorail: Route;
  /** Low silhouettes beyond the playable grid (x, z, w, d, h). */
  skyline: [number, number, number, number, number][];
};
export const MONORAIL_Y = 8.5;

/** mulberry32 — tiny deterministic PRNG. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = {
  punched: ["#e8d9c4", "#d98f6c", "#f0c987", "#9cc5b4", "#e6a5a0", "#b9c7d8", "#f2e6d0", "#c8a98a"],
  glass: ["#a9cbe0", "#9cc0d6", "#b5d3df", "#93b9d0"],
  ribbon: ["#eceff1", "#d7dde3", "#c9d3dc", "#f3efe7"],
  shop: ["#f4d9a6", "#e7b98f", "#cfe0c3", "#f2c6b6", "#e9e1cf"],
  awning: ["#c4553f", "#2f7f73", "#e0a43a", "#3c6aa0", "#8c4f8f"],
  roof: ["#b4553f", "#8b4a3a", "#5d6b78", "#a0603f", "#c0703f"],
  flatRoof: ["#cfd4d6", "#d9cfc0", "#c6d2c2", "#d4cdd8", "#bcc7cf", "#e0d6c4", "#a9b9a6"],
};
const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length) % xs.length]!;

/** Rounded-rectangle loop (counter-clockwise from +x,+z corner) compatible with `routePose`. */
export function loopRoute(cx: number, cz: number, hw: number, hd: number, radius = 2, reverse = false): Route {
  const r = Math.min(radius, hw - 0.1, hd - 0.1), points: [number, number][] = [];
  for (const [ox, oz, start] of [[hw - r, hd - r, 0], [-hw + r, hd - r, 90], [-hw + r, -hd + r, 180], [hw - r, -hd + r, 270]] as const) {
    for (let i = 0; i <= 6; i++) {
      const a = ((start + (i * 90) / 6) * Math.PI) / 180;
      points.push([cx + ox + r * Math.cos(a), cz + oz + r * Math.sin(a)]);
    }
  }
  if (reverse) points.reverse();
  const lengths = points.map((p, i) => Math.hypot(p[0] - points[(i + 1) % points.length]![0], p[1] - points[(i + 1) % points.length]![1]));
  return { points, lengths, length: lengths.reduce((a, b) => a + b, 0) };
}

export type CityOptions = { hqWidth: number; hqDepth: number; seed?: number; rings?: number };

export function createCityPlan({ hqWidth, hqDepth, seed = 20261209, rings = 2 }: CityOptions): CityPlan {
  if (!(hqWidth > 0 && hqDepth > 0) || !Number.isFinite(hqWidth + hqDepth)) throw new Error("Invalid HQ footprint");
  const r = rng(seed);
  // Centre block: HQ + entrance plaza (−z) + car park (+z) + landscaped sides.
  const cx = hqWidth / 2 + 15, cz = hqDepth / 2 + 19;
  const BX = 46, BZ = 40; // outer block sizes (curb to curb)
  const xs: number[] = [], zs: number[] = [];
  for (let k = rings - 1; k >= 0; k--) xs.push(-(cx + ROAD_W / 2 + k * (BX + ROAD_W)));
  for (let k = 0; k < rings; k++) xs.push(cx + ROAD_W / 2 + k * (BX + ROAD_W));
  for (let k = rings - 1; k >= 0; k--) zs.push(-(cz + ROAD_W / 2 + k * (BZ + ROAD_W)));
  for (let k = 0; k < rings; k++) zs.push(cz + ROAD_W / 2 + k * (BZ + ROAD_W));
  const extent = Math.max(xs[xs.length - 1]!, zs[zs.length - 1]!) + ROAD_W / 2 + 36;

  const edgesX = [-extent, ...xs, extent], edgesZ = [-extent, ...zs, extent];
  const centre: Rect = { x0: -cx, z0: -cz, x1: cx, z1: cz };
  const plan: CityPlan = { seed, extent, xs, zs, centre, blocks: [], buildings: [], trees: [], lamps: [], props: [], junctions: [], parking: [], walkLoops: [], monorail: loopRoute(0, 0, xs[xs.length - 1]!, zs[zs.length - 1]!, 4), skyline: [] };

  // Junctions with staggered signal offsets (a mild green wave along x).
  let jid = 0;
  for (const x of xs) for (const z of zs) plan.junctions.push({ id: jid++, x, z, offset: Math.round(((x + extent) / (2 * extent)) * 12 + r() * 4) });

  for (let i = 0; i < edgesX.length - 1; i++) {
    for (let j = 0; j < edgesZ.length - 1; j++) {
      const x0 = edgesX[i]! + (i === 0 ? 0 : ROAD_W / 2), x1 = edgesX[i + 1]! - (i + 1 === edgesX.length - 1 ? 0 : ROAD_W / 2);
      const z0 = edgesZ[j]! + (j === 0 ? 0 : ROAD_W / 2), z1 = edgesZ[j + 1]! - (j + 1 === edgesZ.length - 1 ? 0 : ROAD_W / 2);
      const isCentre = i === rings && j === rings;
      const outer = i === 0 || j === 0 || i === edgesX.length - 2 || j === edgesZ.length - 2;
      const ring = Math.max(Math.abs(i - rings), Math.abs(j - rings));
      const kind = isCentre ? "hq" : !outer && r() < 0.12 ? "park" : "built";
      const block = { x0, z0, x1, z1, kind } as const;
      plan.blocks.push(block);
      // Sidewalk loop for pedestrians (inner blocks only, outer ones are partially off-map).
      if (!outer) plan.walkLoops.push(loopRoute((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 - SIDEWALK / 2, (z1 - z0) / 2 - SIDEWALK / 2, 2, r() < 0.5));
      if (kind === "hq") continue;
      const inner: Rect = { x0: x0 + SIDEWALK, z0: z0 + SIDEWALK, x1: x1 - SIDEWALK, z1: z1 - SIDEWALK };
      if (kind === "park") fillPark(plan, inner, r);
      else fillBlock(plan, inner, ring, r);
    }
  }
  streetscape(plan, r);
  hqGrounds(plan, hqWidth, hqDepth, r);
  skyline(plan, r);
  return plan;
}

function fillPark(plan: CityPlan, b: Rect, r: () => number) {
  const n = 10 + Math.floor(r() * 8);
  for (let k = 0; k < n; k++) {
    const x = b.x0 + 3 + r() * (b.x1 - b.x0 - 6), z = b.z0 + 3 + r() * (b.z1 - b.z0 - 6);
    if (Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) < 5) continue; // central lawn
    plan.trees.push({ x, z, kind: r() < 0.35 ? "cone" : "round", scale: 0.8 + r() * 0.7, tint: r() });
  }
  const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
  for (const [dx, dz, yaw] of [[0, 4, 0], [0, -4, Math.PI], [5, 0, -Math.PI / 2], [-5, 0, Math.PI / 2]] as const) plan.props.push({ kind: "bench", x: mx + dx, z: mz + dz, yaw });
}

function fillBlock(plan: CityPlan, b: Rect, ring: number, r: () => number) {
  const W = b.x1 - b.x0, D = b.z1 - b.z0;
  // Split along the long axis into 1–3 strips, each optionally split in two across.
  const alongX = W >= D;
  const long = Math.max(W, D), short = Math.min(W, D);
  const strips = Math.max(1, Math.round(long / (14 + r() * 7)));
  for (let s = 0; s < strips; s++) {
    const cross = Math.max(1, Math.round(short / (13 + r() * 8)));
    for (let c = 0; c < cross; c++) {
      const lot: Rect = alongX
        ? { x0: b.x0 + (W * s) / strips, x1: b.x0 + (W * (s + 1)) / strips, z0: b.z0 + (D * c) / cross, z1: b.z0 + (D * (c + 1)) / cross }
        : { x0: b.x0 + (W * c) / cross, x1: b.x0 + (W * (c + 1)) / cross, z0: b.z0 + (D * s) / strips, z1: b.z0 + (D * (s + 1)) / strips };
      building(plan, lot, ring, r);
    }
  }
}

function building(plan: CityPlan, lot: Rect, ring: number, r: () => number) {
  const set = 1 + r() * 1.5;
  const w = lot.x1 - lot.x0 - set * 2, d = lot.z1 - lot.z0 - set * 2;
  if (w < 5 || d < 5) return;
  const x = (lot.x0 + lot.x1) / 2, z = (lot.z0 + lot.z1) / 2;
  const roll = r();
  // Low, colourful neighbours around the HQ (so it stays the landmark and street cameras clear the roofs);
  // the taller glass/ribbon offices stand on the outer ring as a skyline backdrop.
  let style: FacadeStyle, floors: number;
  if (ring === 1) { style = roll < 0.15 ? "glass" : roll < 0.35 ? "ribbon" : roll < 0.75 ? "punched" : "shop"; floors = style === "shop" ? 2 + Math.floor(r() * 2) : 2 + Math.floor(r() * 4); }
  else { style = roll < 0.25 ? "glass" : roll < 0.45 ? "ribbon" : roll < 0.75 ? "punched" : "shop"; floors = style === "glass" ? 6 + Math.floor(r() * 6) : style === "shop" ? 2 + Math.floor(r() * 2) : 3 + Math.floor(r() * 5); }
  const small = Math.min(w, d) < 9 && floors <= 3;
  const h = floors * STOREY + (style === "shop" ? 0.6 : 0.9);
  const roof = small && style !== "glass" && r() < 0.6 ? "pitched" : "flat";
  const rooftop: BuildingSpec["rooftop"] = [];
  if (roof === "flat") {
    const units = 1 + Math.floor(r() * 3);
    for (let k = 0; k < units; k++) {
      const uw = 1.4 + r() * 2.2, ud = 1.2 + r() * 2;
      rooftop.push({ x: (r() - 0.5) * Math.max(0, w - uw - 2), z: (r() - 0.5) * Math.max(0, d - ud - 2), w: uw, d: ud, h: 0.8 + r() * 1.4 });
    }
  }
  plan.buildings.push({
    x, z, w, d, h, floors, style, roof, rooftop,
    color: pick(r, PALETTE[style]),
    roofColor: roof === "pitched" ? pick(r, PALETTE.roof) : pick(r, PALETTE.flatRoof),
    storefront: style === "shop" || (style === "punched" && r() < 0.35) ? pick(r, PALETTE.awning) : null,
  });
  // Yard tree in a generous setback.
  if (set > 1.8 && r() < 0.5) plan.trees.push({ x: lot.x0 + 1.2, z: lot.z0 + 1.2, kind: r() < 0.3 ? "cone" : "round", scale: 0.6 + r() * 0.3, tint: r() });
}

/** Street trees, lamps and bus stops along every sidewalk, kept clear of junction corners. */
function streetscape(plan: CityPlan, r: () => number) {
  const { xs, zs, extent } = plan;
  const nearJunction = (a: number, lines: number[]) => lines.some((l) => Math.abs(a - l) < ROAD_W / 2 + CROSSWALK + 3);
  const off = ROAD_W / 2 + SIDEWALK * 0.62;
  const centre = plan.centre;
  const inCentre = (x: number, z: number) => x > centre.x0 - 1 && x < centre.x1 + 1 && z > centre.z0 - 1 && z < centre.z1 + 1;
  for (const x of xs) for (const side of [-1, 1]) {
    for (let z = -extent + 6, k = 0; z < extent - 4; z += 12, k++) {
      if (nearJunction(z, zs)) continue;
      const px = x + side * off;
      if (k % 2 === 0) plan.lamps.push({ x: x + side * (ROAD_W / 2 + 0.5), z, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      else if (!inCentre(px, z)) plan.trees.push({ x: px, z, kind: "round", scale: 0.65 + r() * 0.2, tint: r() * 0.6 });
    }
  }
  for (const z of zs) for (const side of [-1, 1]) {
    for (let x = -extent + 6, k = 0; x < extent - 4; x += 12, k++) {
      if (nearJunction(x, xs)) continue;
      const pz = z + side * off;
      if (k % 2 === 0) plan.lamps.push({ x, z: z + side * (ROAD_W / 2 + 0.5), yaw: side > 0 ? Math.PI : 0 });
      else if (!inCentre(x, pz)) plan.trees.push({ x, z: pz, kind: "round", scale: 0.65 + r() * 0.2, tint: r() * 0.6 });
    }
  }
  // One bus stop on each side of the HQ's entrance street.
  const zEntrance = zs[Math.floor(zs.length / 2) - 1]!;
  plan.props.push({ kind: "busStop", x: -12, z: zEntrance + ROAD_W / 2 + SIDEWALK / 2, yaw: 0 });
  plan.props.push({ kind: "busStop", x: 14, z: zEntrance - ROAD_W / 2 - SIDEWALK / 2, yaw: Math.PI });
}

/** Entrance plaza (−z), car park (+z) and planted sides around the HQ footprint. */
function hqGrounds(plan: CityPlan, W: number, D: number, r: () => number) {
  const c = plan.centre;
  // Car park: one row of stalls facing the building, aisle along the street side.
  const stallW = 2.7, stallD = 5.2, rowZ = D / 2 + 3 + stallD / 2;
  const count = Math.floor((c.x1 - c.x0 - 12) / stallW);
  for (let k = 0; k < count; k++) {
    const x = c.x0 + 6 + stallW / 2 + k * stallW;
    plan.parking.push({ x, z: rowZ, yaw: Math.PI, occupied: r() < 0.62, tint: r() });
  }
  // Plaza: planters with trees, benches, bollards, flags, bins.
  const pz = -D / 2 - 7;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const x = sx * (6 + k * 6.5);
      plan.props.push({ kind: "planter", x, z: pz - 2, yaw: 0 });
      plan.trees.push({ x, z: pz - 2, kind: "round", scale: 0.7, tint: 0.3 + r() * 0.3 });
      plan.props.push({ kind: "bench", x: x + sx * 2.6, z: pz - 2, yaw: sx > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
    plan.props.push({ kind: "bin", x: sx * 4.2, z: pz + 1.5, yaw: 0 });
    for (let k = 0; k < 4; k++) plan.props.push({ kind: "bollard", x: sx * (3 + k * 1.4), z: c.z0 + SIDEWALK + 0.6, yaw: 0 });
  }
  for (let k = -1; k <= 1; k++) plan.props.push({ kind: "flag", x: W / 2 + 3, z: -D / 2 - 3 - k * 1.6, yaw: 0 });
  // Landscaped sides.
  for (const sx of [-1, 1]) {
    for (let z = -D / 2 + 1; z <= D / 2 - 1; z += 4.5) plan.trees.push({ x: sx * (W / 2 + 6 + r() * 3), z, kind: r() < 0.4 ? "cone" : "round", scale: 0.6 + r() * 0.35, tint: r() });
  }
}

function skyline(plan: CityPlan, r: () => number) {
  const R0 = plan.extent + 25;
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2 + r() * 0.05;
    const rad = R0 + r() * 70;
    const w = 10 + r() * 22, d = 10 + r() * 22, h = 6 + r() * 18;
    plan.skyline.push([Math.cos(a) * rad, Math.sin(a) * rad, w, d, h]);
  }
}
