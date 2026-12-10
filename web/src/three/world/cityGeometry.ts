/**
 * City mesh builders: every static part of the city is accumulated into a handful of vertex-coloured
 * BufferGeometries (one draw call each) instead of hundreds of individual meshes.
 */
import * as THREE from "three";
import { CROSSWALK, CURB_H, ROAD_W, SIDEWALK, STOP_OFFSET, STOREY, type BuildingSpec, type CityPlan, type FacadeStyle, type PropSpec } from "./cityPlan";

const col = new THREE.Color();

/** Accumulates flat-shaded, vertex-coloured triangles (optionally with UVs). */
export class GeoBuilder {
  pos: number[] = []; nrm: number[] = []; clr: number[] = []; uv: number[] = [];
  constructor(private withUv = false) {}
  /** Quad from 4 corners (counter-clockwise seen from the normal side). */
  quad(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, d: THREE.Vector3Like, color: string | THREE.Color, uvs?: [number, number][]) {
    const e1 = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), e2 = new THREE.Vector3(d.x - a.x, d.y - a.y, d.z - a.z);
    const n = e1.cross(e2).normalize();
    col.set(color);
    for (const [i, p] of ([[0, a], [1, b], [2, c], [0, a], [2, c], [3, d]] as const)) {
      this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.clr.push(col.r, col.g, col.b);
      if (this.withUv) { const u = uvs?.[i === 0 ? 0 : i] ?? [0, 0]; this.uv.push(u[0], u[1]); }
    }
  }
  /** Flat horizontal rectangle at height y (faces up). */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, color: string | THREE.Color) {
    this.quad({ x: x0, y, z: z1 }, { x: x1, y, z: z1 }, { x: x1, y, z: z0 }, { x: x0, y, z: z0 }, color);
  }
  /** Axis-aligned box (no bottom face), optionally rotated about y around its centre. */
  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, color: string | THREE.Color, yaw = 0, top: string | THREE.Color = color) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (x: number, y: number, z: number) => ({ x: cx + x * c + z * s, y, z: cz - x * s + z * c });
    const hw = w / 2, hd = d / 2, y1 = y0 + h;
    this.quad(P(-hw, y1, hd), P(hw, y1, hd), P(hw, y1, -hd), P(-hw, y1, -hd), top);
    this.quad(P(-hw, y0, hd), P(hw, y0, hd), P(hw, y1, hd), P(-hw, y1, hd), color);
    this.quad(P(hw, y0, -hd), P(-hw, y0, -hd), P(-hw, y1, -hd), P(hw, y1, -hd), color);
    this.quad(P(hw, y0, hd), P(hw, y0, -hd), P(hw, y1, -hd), P(hw, y1, hd), color);
    this.quad(P(-hw, y0, -hd), P(-hw, y0, hd), P(-hw, y1, hd), P(-hw, y1, -hd), color);
  }
  /** Gable roof over a w×d footprint, ridge along the longer side. */
  gable(cx: number, y0: number, cz: number, w: number, d: number, rise: number, color: string, gableColor: string) {
    const alongX = w >= d, hw = w / 2 + 0.35, hd = d / 2 + 0.35, y1 = y0 + rise;
    if (alongX) {
      this.quad({ x: cx - hw, y: y0, z: cz + hd }, { x: cx + hw, y: y0, z: cz + hd }, { x: cx + hw, y: y1, z: cz }, { x: cx - hw, y: y1, z: cz }, color);
      this.quad({ x: cx + hw, y: y0, z: cz - hd }, { x: cx - hw, y: y0, z: cz - hd }, { x: cx - hw, y: y1, z: cz }, { x: cx + hw, y: y1, z: cz }, color);
      this.tri({ x: cx + w / 2, y: y0, z: cz + d / 2 }, { x: cx + w / 2, y: y0, z: cz - d / 2 }, { x: cx + w / 2, y: y1, z: cz }, gableColor);
      this.tri({ x: cx - w / 2, y: y0, z: cz - d / 2 }, { x: cx - w / 2, y: y0, z: cz + d / 2 }, { x: cx - w / 2, y: y1, z: cz }, gableColor);
    } else {
      this.quad({ x: cx + hw, y: y0, z: cz + hd }, { x: cx + hw, y: y0, z: cz - hd }, { x: cx, y: y1, z: cz - hd }, { x: cx, y: y1, z: cz + hd }, color);
      this.quad({ x: cx - hw, y: y0, z: cz - hd }, { x: cx - hw, y: y0, z: cz + hd }, { x: cx, y: y1, z: cz + hd }, { x: cx, y: y1, z: cz - hd }, color);
      this.tri({ x: cx - w / 2, y: y0, z: cz + d / 2 }, { x: cx + w / 2, y: y0, z: cz + d / 2 }, { x: cx, y: y1, z: cz + d / 2 }, gableColor);
      this.tri({ x: cx + w / 2, y: y0, z: cz - d / 2 }, { x: cx - w / 2, y: y0, z: cz - d / 2 }, { x: cx, y: y1, z: cz - d / 2 }, gableColor);
    }
  }
  tri(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, color: string) {
    const n = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).cross(new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z)).normalize();
    col.set(color);
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.clr.push(col.r, col.g, col.b); if (this.withUv) this.uv.push(0, 0); }
  }
  /** Vertical wall quad with world-metre UVs scaled by (uScale, vScale). */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: string, uScale: number, vScale: number, u0 = 0) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    this.quad({ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z0 }, color, [
      [u0 / uScale, y0 / vScale], [(u0 + len) / uScale, y0 / vScale], [(u0 + len) / uScale, y1 / vScale], [u0 / uScale, y1 / vScale],
    ]);
  }
  /** Faceted low-poly blob (icosahedron), e.g. a tree crown or shrub; `sy` squashes it vertically. */
  blob(cx: number, cy: number, cz: number, r: number, sy: number, color: string, detail = 1) {
    const ico = new THREE.IcosahedronGeometry(r, detail).toNonIndexed();
    const p = ico.attributes.position!;
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k) => ({ x: cx + p.getX(i + k), y: cy + p.getY(i + k) * sy, z: cz + p.getZ(i + k) }));
      this.tri(v[0]!, v[1]!, v[2]!, color);
    }
    ico.dispose();
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.clr, 3));
    if (this.withUv) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.pos.length === 0; }
}

// ───────────── Facade textures (procedural canvas; 8 bays × 8 storeys so lit windows vary at night) ─────────────

export const FACADE: Record<FacadeStyle | "store", { bay: number; storey: number }> = {
  glass: { bay: 1.6, storey: STOREY }, punched: { bay: 3, storey: STOREY }, ribbon: { bay: 3.2, storey: STOREY }, shop: { bay: 3, storey: STOREY }, store: { bay: 4, storey: STOREY },
};
const CELLS = 8, PX = 32;

function seeded(n: number) { let a = n; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Returns [albedo, emissive] canvas textures for a style. Albedo is near-white where the vertex colour should show. */
export function facadeTextures(style: FacadeStyle | "store"): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = CELLS * PX;
  const make = () => { const c = document.createElement("canvas"); c.width = c.height = size; return c; };
  const ca = make(), ce = make();
  const a = ca.getContext("2d")!, e = ce.getContext("2d")!;
  const r = seeded(style.length * 977 + 13);
  a.fillStyle = "#ffffff"; a.fillRect(0, 0, size, size);
  e.fillStyle = "#000000"; e.fillRect(0, 0, size, size);
  const lit = ["#ffd9a0", "#ffe7bf", "#fff3d6", "#cfe3ff"];
  for (let row = 0; row < CELLS; row++) for (let colN = 0; colN < CELLS; colN++) {
    const x = colN * PX, y = row * PX;
    const on = r() < 0.42, glow = lit[Math.floor(r() * lit.length)]!;
    const win = (wx: number, wy: number, ww: number, wh: number, glassC: string) => {
      a.fillStyle = glassC; a.fillRect(x + wx, y + wy, ww, wh);
      a.fillStyle = "rgba(255,255,255,0.25)"; a.fillRect(x + wx, y + wy, ww, 2);
      if (on) { e.fillStyle = glow; e.fillRect(x + wx + 1, y + wy + 1, ww - 2, wh - 2); }
    };
    if (style === "glass") {
      // Curtain wall: glass with thin mullions + a spandrel band (tinted via vertex colour).
      a.fillStyle = "#c7d6e0"; a.fillRect(x, y, PX, PX);
      win(1, 5, PX - 2, PX - 6, "#6f97b0");
      a.fillStyle = "#e8eef2"; a.fillRect(x, y + PX - 5, PX, 5);
    } else if (style === "punched") {
      win(8, 8, PX - 16, PX - 13, "#4a6070");
      a.fillStyle = "#d9d4cc"; a.fillRect(x + 6, y + PX - 5, PX - 12, 2); // sill
    } else if (style === "ribbon") {
      win(0, 9, PX, PX - 17, "#4d6474");
      a.fillStyle = "#cfd5da"; a.fillRect(x + PX - 1, y + 9, 1, PX - 17);
    } else if (style === "shop") {
      win(7, 7, PX - 14, PX - 12, "#55697a");
    } else {
      // Storefront: big glazing over a kick plate, sign band above.
      a.fillStyle = "#2f3a44"; a.fillRect(x, y, PX, 7);
      win(2, 8, PX - 4, PX - 13, "#6d8a9c");
      a.fillStyle = "#8b8f93"; a.fillRect(x, y + PX - 4, PX, 4);
      if (r() < 0.7) { e.fillStyle = "#fff0c8"; e.fillRect(x + 3, y + 9, PX - 6, PX - 15); }
    }
  }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  return [tex(ca, true), tex(ce, true)];
}

// ───────────── Builders ─────────────

/** Facade walls per style (UV-tiled), plus roofs/rooftop/awnings (vertex colour only). */
export function buildBuildings(plan: CityPlan) {
  const walls: Record<FacadeStyle | "store", GeoBuilder> = { glass: new GeoBuilder(true), punched: new GeoBuilder(true), ribbon: new GeoBuilder(true), shop: new GeoBuilder(true), store: new GeoBuilder(true) };
  const roofs = new GeoBuilder();
  for (const b of plan.buildings) addBuilding(b, walls, roofs);
  // Distant skyline silhouettes (low detail, hazy).
  for (const [x, z, w, d, h] of plan.skyline) roofs.box(x, 0, z, w, h, d, "#9fb2a8", 0, "#a8bbae");
  return { walls, roofs };
}

function addBuilding(b: BuildingSpec, walls: Record<FacadeStyle | "store", GeoBuilder>, roofs: GeoBuilder) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const style: FacadeStyle = b.style === "shop" ? "punched" : b.style;
  const f = FACADE[style];
  const base = CURB_H + 0.15;
  const groundTop = b.storefront ? base + STOREY : base;
  const bw = walls[style], uS = f.bay * CELLS, vS = f.storey * CELLS;
  // Upper walls (counter-clockwise outward faces), offset u per face so bays don't repeat in lockstep.
  const faces: [number, number, number, number][] = [[x0, z1, x1, z1], [x1, z1, x1, z0], [x1, z0, x0, z0], [x0, z0, x0, z1]];
  faces.forEach(([ax, az, bx, bz], i) => bw.wall(ax, az, bx, bz, groundTop, b.h, b.color, uS, vS, i * f.bay * 3));
  if (b.storefront) {
    const s = FACADE.store;
    faces.forEach(([ax, az, bx, bz], i) => walls.store.wall(ax, az, bx, bz, base, groundTop, "#f4f1ea", s.bay * CELLS, s.storey * CELLS, i * 5));
    // Awnings on the two long faces.
    const long = b.w >= b.d;
    for (const sgn of [-1, 1]) {
      if (long) roofs.box(b.x, base + 2.7, b.z + sgn * (b.d / 2 + 0.6), b.w - 0.6, 0.18, 1.2, b.storefront, 0);
      else roofs.box(b.x + sgn * (b.w / 2 + 0.6), base + 2.7, b.z, 1.2, 0.18, b.d - 0.6, b.storefront, 0);
    }
  }
  // Plinth.
  roofs.box(b.x, 0, b.z, b.w + 0.3, base, b.d + 0.3, "#b9b4aa");
  if (b.roof === "pitched") {
    roofs.box(b.x, b.h - 0.05, b.z, b.w + 0.1, 0.12, b.d + 0.1, "#ddd6ca");
    roofs.gable(b.x, b.h + 0.07, b.z, b.w, b.d, Math.min(b.w, b.d) * 0.32, b.roofColor, b.color);
  } else {
    roofs.box(b.x, b.h, b.z, b.w + 0.35, 0.45, b.d + 0.35, "#e3e1dc", 0, b.roofColor);
    for (const u of b.rooftop) roofs.box(b.x + u.x, b.h + 0.45, b.z + u.z, u.w, u.h, u.d, "#c5cacf", 0, "#aab1b8");
  }
}

/** Asphalt, sidewalks, lots, markings, crossings, car park. */
export function buildGround(plan: CityPlan) {
  const g = new GeoBuilder();
  const E = plan.extent, OUT = E + 140;
  g.flat(-OUT, -OUT, OUT, OUT, -0.06, "#86a872"); // countryside beyond the grid
  g.flat(-E, -E, E, E, 0, "#454b52"); // asphalt everywhere; blocks sit on top
  for (const b of plan.blocks) {
    g.box((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2, b.x1 - b.x0, CURB_H, b.z1 - b.z0, "#9fa3a3", 0, "#c9c6bf"); // curb + sidewalk
    const ix0 = b.x0 + SIDEWALK, iz0 = b.z0 + SIDEWALK, ix1 = b.x1 - SIDEWALK, iz1 = b.z1 - SIDEWALK;
    if (b.kind === "hq") g.box((ix0 + ix1) / 2, CURB_H, (iz0 + iz1) / 2, ix1 - ix0, 0.15, iz1 - iz0, "#b4b0a8", 0, "#d8d2c6");
    else g.flat(ix0, iz0, ix1, iz1, CURB_H + 0.01, b.kind === "park" ? "#7fae63" : "#93b27c");
    // Sidewalk paving joints.
    for (let x = b.x0 + 1.5; x < b.x1; x += 3) { g.flat(x - 0.03, b.z0, x + 0.03, b.z0 + SIDEWALK, CURB_H + 0.012, "#b4b1aa"); g.flat(x - 0.03, b.z1 - SIDEWALK, x + 0.03, b.z1, CURB_H + 0.012, "#b4b1aa"); }
  }
  // Lane markings: dashed centre line between junction boxes, stop lines and zebra crossings.
  const lines = (fixed: number, axis: "x" | "z", cross: number[]) => {
    const stations = [-E, ...cross, E];
    for (let k = 0; k < stations.length - 1; k++) {
      const a = stations[k]! + (k === 0 ? 0 : STOP_OFFSET), b = stations[k + 1]! - (k + 1 === stations.length - 1 ? 0 : STOP_OFFSET);
      for (let s = a + 1; s < b - 2; s += 6) {
        if (axis === "x") g.flat(s, fixed - 0.07, s + 3, fixed + 0.07, 0.012, "#efe9d6");
        else g.flat(fixed - 0.07, s, fixed + 0.07, s + 3, 0.012, "#efe9d6");
      }
    }
  };
  for (const x of plan.xs) lines(x, "z", plan.zs);
  for (const z of plan.zs) lines(z, "x", plan.xs);
  for (const j of plan.junctions) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      // Zebra just outside the junction box, stop line behind it (on the approach half only).
      const c0 = ROAD_W / 2 + 0.2, c1 = ROAD_W / 2 + CROSSWALK;
      for (let t = -ROAD_W / 2 + 0.4; t < ROAD_W / 2 - 0.3; t += 0.9) {
        if (dx) g.flat(j.x + dx * (dx > 0 ? c0 : c1), j.z + t, j.x + dx * (dx > 0 ? c1 : c0), j.z + t + 0.5, 0.013, "#f2efe6");
        else g.flat(j.x + t, j.z + dz * (dz > 0 ? c0 : c1), j.x + t + 0.5, j.z + dz * (dz > 0 ? c1 : c0), 0.013, "#f2efe6");
      }
      const s = STOP_OFFSET - 0.1;
      // Left-hand traffic: vehicles arriving from +x travel −x and keep left → +z half.
      if (dx) g.flat(j.x + dx * s - 0.2, j.z + (dx > 0 ? 0 : -ROAD_W / 2 + 0.2), j.x + dx * s + 0.2, j.z + (dx > 0 ? ROAD_W / 2 - 0.2 : 0), 0.013, "#f2efe6");
      else g.flat(j.x + (dz > 0 ? -ROAD_W / 2 + 0.2 : 0), j.z + dz * s - 0.2, j.x + (dz > 0 ? 0 : ROAD_W / 2 - 0.2), j.z + dz * s + 0.2, 0.013, "#f2efe6");
    }
  }
  return g.build();
}

/** HQ grounds overlay: plaza paving pattern, car-park asphalt and stall lines (sits on the raised HQ block). */
export function buildHQGrounds(plan: CityPlan, hqW: number, hqD: number) {
  const g = new GeoBuilder();
  const c = plan.centre, top = CURB_H + 0.15 + 0.01;
  const ix0 = c.x0 + SIDEWALK, ix1 = c.x1 - SIDEWALK, iz0 = c.z0 + SIDEWALK, iz1 = c.z1 - SIDEWALK;
  // Entrance plaza: lighter stone with a central walk to the doors.
  g.flat(ix0, iz0, ix1, -hqD / 2, top, "#e3ddd0");
  g.flat(-3, iz0, 3, -hqD / 2, top + 0.002, "#cfc5b2");
  for (let z = iz0 + 2; z < -hqD / 2; z += 2) g.flat(ix0, z - 0.03, ix1, z + 0.03, top + 0.003, "#cdc6b8");
  // Car park on the +z side.
  const pz0 = hqD / 2 + 2.6, pz1 = iz1;
  g.flat(ix0 + 3, pz0, ix1 - 3, pz1, top, "#50565d");
  for (const s of plan.parking) {
    g.flat(s.x - 1.35 - 0.05, pz0 + 0.4, s.x - 1.35 + 0.05, pz0 + 5.6, top + 0.004, "#eeeeea");
  }
  const last = plan.parking[plan.parking.length - 1];
  if (last) g.flat(last.x + 1.35 - 0.05, pz0 + 0.4, last.x + 1.35 + 0.05, pz0 + 5.6, top + 0.004, "#eeeeea");
  // Driveway to the street.
  g.flat(ix1 - 9, pz0 + 6, ix1 - 3, iz1 + SIDEWALK, top - 0.001, "#50565d");
  // Lawns on the sides.
  g.flat(ix0, -hqD / 2, -hqW / 2 - 1.5, pz0, top + 0.001, "#86b26b");
  g.flat(hqW / 2 + 1.5, -hqD / 2, ix1, pz0, top + 0.001, "#86b26b");
  return g.build();
}

/** Street furniture + props as one vertex-coloured mesh; lamp heads separately (they glow at night). */
export function buildProps(plan: CityPlan) {
  const g = new GeoBuilder(), heads = new GeoBuilder();
  const y0 = CURB_H;
  for (const l of plan.lamps) {
    g.box(l.x, y0, l.z, 0.16, 6, 0.16, "#3c4249");
    const ax = Math.sin(l.yaw), az = Math.cos(l.yaw);
    g.box(l.x + ax * 0.8, y0 + 5.9, l.z + az * 0.8, 0.12, 0.1, 1.6, "#3c4249", l.yaw);
    heads.box(l.x + ax * 1.5, y0 + 5.68, l.z + az * 1.5, 0.35, 0.22, 0.7, "#fff1d0", l.yaw);
  }
  for (const p of plan.props) addProp(g, p, plan);
  // Signal poles: one per approach, on the near-side corner (left-hand traffic → left kerb).
  for (const j of plan.junctions) for (const pole of signalPoles(j)) {
    g.box(pole.x, y0, pole.z, 0.18, 4.2, 0.18, "#2e3338");
    g.box(pole.hx, y0 + 3.2, pole.hz, 0.45, 1.25, 0.45, "#22262b", pole.yaw);
  }
  return { props: g.build(), heads: heads.build() };
}

/** Pole + signal-head placement facing the approaching traffic. `dir` = travel direction of that approach. */
export function signalPoles(j: { x: number; z: number }) {
  const out: { x: number; z: number; hx: number; hz: number; yaw: number; dir: [number, number]; axis: "x" | "z" }[] = [];
  const o = ROAD_W / 2 + 0.6;
  for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) {
    // Approach travelling `dir` stops before the junction; its signal stands on the far-left corner past the box.
    const lx = dir[1], lz = -dir[0]; // left of heading
    const x = j.x + dir[0] * o + lx * o, z = j.z + dir[1] * o + lz * o;
    out.push({ x, z, hx: x, hz: z, yaw: Math.atan2(-dir[0], -dir[1]), dir, axis: dir[0] !== 0 ? "x" : "z" });
  }
  return out;
}

function addProp(g: GeoBuilder, p: PropSpec, plan: CityPlan) {
  const y = plan.centre.x0 < p.x && p.x < plan.centre.x1 && plan.centre.z0 + SIDEWALK < p.z && p.z < plan.centre.z1 - SIDEWALK ? CURB_H + 0.15 : CURB_H;
  switch (p.kind) {
    case "bench":
      g.box(p.x, y + 0.42, p.z, 1.6, 0.08, 0.45, "#a0714c", p.yaw);
      g.box(p.x - Math.cos(p.yaw) * 0.65, y, p.z + Math.sin(p.yaw) * 0.65, 0.08, 0.42, 0.4, "#33383d", p.yaw);
      g.box(p.x + Math.cos(p.yaw) * 0.65, y, p.z - Math.sin(p.yaw) * 0.65, 0.08, 0.42, 0.4, "#33383d", p.yaw);
      g.box(p.x - Math.sin(p.yaw) * 0.22, y + 0.5, p.z - Math.cos(p.yaw) * 0.22, 1.6, 0.4, 0.06, "#a0714c", p.yaw);
      break;
    case "planter":
      g.box(p.x, y, p.z, 2.2, 0.55, 2.2, "#bfb8aa", 0, "#6a5843");
      break;
    case "bin":
      g.box(p.x, y, p.z, 0.45, 0.85, 0.45, "#3d5a4c", 0, "#2b3136");
      break;
    case "bollard":
      g.box(p.x, y, p.z, 0.22, 0.85, 0.22, "#d7d9da", 0, "#c9a227");
      break;
    case "flag":
      g.box(p.x, y, p.z, 0.1, 8, 0.1, "#d7dadc");
      g.box(p.x + 0.75, y + 6.6, p.z, 1.4, 0.9, 0.03, ["#1f3a5f", "#c9a24a", "#2a7f8f"][Math.round(Math.abs(p.z * 10)) % 3]!);
      break;
    case "busStop": {
      g.box(p.x, y, p.z, 4.2, 0.12, 1.6, "#6c7177", p.yaw);
      g.box(p.x, y + 2.5, p.z, 4.4, 0.12, 1.9, "#2f3a46", p.yaw);
      for (const sx of [-2, 2]) g.box(p.x + Math.cos(p.yaw) * sx, y, p.z - Math.sin(p.yaw) * sx, 0.1, 2.5, 0.1, "#2f3a46", p.yaw);
      g.box(p.x + Math.sin(p.yaw) * 0.75, y + 0.3, p.z + Math.cos(p.yaw) * 0.75, 4, 2, 0.05, "#a9c3d3", p.yaw);
      g.box(p.x, y + 0.45, p.z, 2.6, 0.08, 0.45, "#a0714c", p.yaw);
      break;
    }
  }
}
