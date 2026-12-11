/**
 * Pure geometry builders for the modern HQ exterior (no React, unit-tested):
 *   • curtain-wall shells with vertical timber-tone fins on every mullion,
 *   • a double-height glass entrance lobby (atrium) on the −z facade, split at the second-floor line so the
 *     upper half can hide while an interior floor is being viewed,
 *   • a rooftop garden (planted beds, deck, lawn, pergola lounge, bollard lights) beside the plant/service zone.
 */
import { GeoBuilder } from "./cityGeometry";

export const SLAB = 0.45;
export const BAY = 1.5;
export const NAVY = "#14304d", GOLD = "#c9a45c", GRAPHITE = "#2a3440";
export const FIN = { w: 0.08, d: 0.42, color: "#9a7350", top: "#b88d5f" };

export type Shell = { level: number; y0: number; y1: number; w: number; d: number; first?: boolean };
/** A span of the −z facade (x0..x1) on the given levels where fins are omitted (the atrium covers it). */
export type FinGap = { x0: number; x1: number; levels: number[] };
export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** Distances along a facade of length `len` where fins sit: every mullion, clear of the corner columns. */
export function finOffsets(len: number, bay = BAY, clear = 0.5): number[] {
  const out: number[] = [];
  for (let t = bay; t < len - 1e-6; t += bay) if (t >= clear && len - t >= clear) out.push(t);
  return out;
}

export function buildShellGeometry(shells: Shell[], outset: number, gap?: FinGap) {
  const glass = new GeoBuilder(true), solid = new GeoBuilder();
  for (const s of shells) {
    const hw = s.w / 2 + outset, hd = s.d / 2 + outset;
    const faces: [number, number, number, number][] = [[-hw, hd, hw, hd], [hw, hd, hw, -hd], [hw, -hd, -hw, -hd], [-hw, -hd, -hw, hd]];
    // Fins run from the slab below (except on the lowest storey) to the top of this storey's glass.
    const fy0 = s.first ? s.y0 : s.y0 - SLAB, fh = s.y1 - fy0;
    faces.forEach(([ax, az, bx, bz], fi) => {
      const len = Math.hypot(bx - ax, bz - az);
      // v runs 0→1 over one storey (y0 = top of the slab below).
      glass.quad({ x: ax, y: s.y0, z: az }, { x: bx, y: s.y0, z: bz }, { x: bx, y: s.y1, z: bz }, { x: ax, y: s.y1, z: az }, "#ffffff", [[0, 0], [len / (BAY * 6), 0], [len / (BAY * 6), 1], [0, 1]]);
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux; // outward normal
      const alongX = Math.abs(ux) > 0.5;
      for (const t of finOffsets(len)) {
        const x = ax + ux * t + nx * (FIN.d / 2), z = az + uz * t + nz * (FIN.d / 2);
        if (gap && fi === 2 && gap.levels.includes(s.level) && x > gap.x0 && x < gap.x1) continue;
        solid.box(x, fy0, z, alongX ? FIN.w : FIN.d, fh, alongX ? FIN.d : FIN.w, FIN.color, 0, FIN.top);
      }
    });
    // Corner columns and the slab cap above this storey (visible where the next floor steps back).
    for (const [cx, cz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as const) solid.box(cx, s.y0, cz, 0.42, s.y1 - s.y0, 0.42, NAVY);
    solid.box(0, s.y1 - 0.02, 0, s.w + outset * 2 + 0.3, 0.12, s.d + outset * 2 + 0.3, NAVY, 0, "#9aa3ab");
  }
  return { glass: glass.build(), solid: solid.build() };
}

// ───────────────────────────── Double-height glass lobby ─────────────────────────────

export type AtriumSpec = { w: number; d: number; split: number; h: number; zFace: number; door: { r: number; h: number; x: number } };

/**
 * Lobby box in front of the entrance: `split` = second-floor line, `h` = underside of the third-floor slab.
 * `doorX` (local to the lobby centre) lines the revolving door up with the building's entrance doorway
 * (the reception room's door on the facade); it is kept clear of the corner posts.
 */
export function atriumSpec(groundDepth: number, storeyRises: number[], doorX = 0): AtriumSpec {
  const r1 = storeyRises[0] ?? 3.6, r2 = storeyRises[1] ?? 3.6;
  const w = 10, r = 1.1, room = w / 2 - r - 0.4;
  return { w, d: 4, split: r1 - SLAB, h: r1 + r2 - SLAB, zFace: -groundDepth / 2 - 0.02, door: { r, h: 2.4, x: Math.max(-room, Math.min(room, doorX)) } };
}

/** Atrium frames/glass split into the always-visible ground part and the upper half. Local to the entrance x. */
export function buildAtrium(a: AtriumSpec) {
  const lowF = new GeoBuilder(), highF = new GeoBuilder(), lowG = new GeoBuilder(), highG = new GeoBuilder();
  const hw = a.w / 2, zb = a.zFace, zf = a.zFace - a.d, zc = (zb + zf) / 2;
  const both = (fn: (g: GeoBuilder, y0: number, y1: number) => void) => { fn(lowF, 0, a.split); fn(highF, a.split, a.h); };
  // Posts (front corners + facade returns), front mullions (clear of the revolving door), side mullions.
  both((g, y0, y1) => {
    for (const [x, z] of [[-hw, zf], [hw, zf], [-hw, zb - 0.09], [hw, zb - 0.09]] as const) g.box(x, y0, z, 0.18, y1 - y0, 0.18, GRAPHITE);
    for (let x = -hw + 1.25; x < hw - 0.1; x += 1.25) if (Math.abs(x - a.door.x) > a.door.r + 0.15 || y0 >= a.split) g.box(x, y0, zf, 0.06, y1 - y0, 0.1, GRAPHITE);
    for (let z = zf + 1; z < zb - 0.3; z += 1) for (const x of [-hw, hw]) g.box(x, y0, z, 0.1, y1 - y0, 0.06, GRAPHITE);
  });
  // Door head + transom band at the second-floor line (carries the entrance sign).
  lowF.box(a.door.x, a.door.h, zf, (a.door.r + 0.15) * 2, 0.1, 0.12, GRAPHITE);
  lowF.box(0, a.split - 0.55, zf - 0.02, a.w + 0.18, 0.55, 0.2, NAVY, 0, GOLD);
  lowF.box(0, a.split - 0.6, zf - 0.13, a.w + 0.18, 0.05, 0.04, GOLD);
  for (const x of [-hw, hw]) lowF.box(x, a.split - 0.55, zc, 0.2, 0.55, a.d, NAVY, 0, GOLD);
  // Roof plate cantilevered past the glass, gold edge.
  highF.box(0, a.h, zc - 0.3, a.w + 1, 0.32, a.d + 0.6, "#e9edf1", 0, "#d3d8dd");
  highF.box(0, a.h + 0.1, zf - 0.6 - 0.02, a.w + 1.02, 0.06, 0.04, GOLD);
  // Stone floor, feature tree in a planter, bench (on the side away from the walk-through).
  lowF.box(0, 0, zc, a.w - 0.1, 0.03, a.d - 0.1, "#cfc9bf", 0, "#ded8ce");
  // centred door: tree west, bench east (as before); off-centre door: both on the half it is not in
  const off = a.door.x > 0.5 ? 1 : a.door.x < -0.5 ? -1 : 0;
  const tx = off < 0 ? hw - 1.6 : -hw + 1.6;
  lowF.box(tx, 0, zc, 1.5, 0.6, 1.5, GRAPHITE, 0, "#5b4636");
  lowF.box(tx, 0.6, zc, 0.2, 2.5, 0.2, "#6e5440");
  lowF.blob(tx, 3.3, zc, 1.15, 0.85, "#4f8a4a");
  lowF.blob(tx + 0.5, 3.9, zc - 0.3, 0.8, 0.85, "#6fa851");
  lowF.box(off > 0 ? -hw + 3.7 : off < 0 ? hw - 3.7 : hw - 1.7, 0, zc + 0.6, 2, 0.45, 0.6, "#b08a63", 0, "#c49c72");
  // Glass: front (with the door opening), sides; low and high halves.
  const pane = (g: GeoBuilder, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) =>
    g.quad({ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z0 }, "#ffffff");
  const dw = a.door.r + 0.15, dx = a.door.x;
  pane(lowG, -hw, zf, dx - dw, zf, 0, a.split - 0.55); pane(lowG, dx + dw, zf, hw, zf, 0, a.split - 0.55); pane(lowG, dx - dw, zf, dx + dw, zf, a.door.h + 0.1, a.split - 0.55);
  for (const x of [-hw, hw]) pane(lowG, x, zb, x, zf, 0, a.split - 0.55);
  pane(highG, -hw, zf, hw, zf, a.split, a.h);
  for (const x of [-hw, hw]) pane(highG, x, zb, x, zf, a.split, a.h);
  return { lowFrame: lowF.build(), highFrame: highF.build(), lowGlass: lowG.build(), highGlass: highG.build() };
}

// ───────────────────────────── Rooftop garden ─────────────────────────────

export type RoofLayout = {
  garden: Rect; deck: Rect; lawn: Rect; pergola: Rect; beds: Rect[];
  lift: Rect; ac: Rect[]; solar: Rect[];
};

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });

/** Garden on the west part of the roof, plant (lift overrun, AC, solar) on the east, inside a `w × d` parapet. */
export function roofLayout(w: number, d: number): RoofLayout {
  const m = 0.5, hw = w / 2, hd = d / 2, bed = 1.1;
  const sx0 = Math.max(-hw + 8, Math.min(hw - 8, w * 0.14)); // services start
  const garden = { x0: -hw + m, x1: sx0 - 0.8, z0: -hd + m, z1: hd - m };
  const beds = [
    { x0: garden.x0, x1: garden.x1, z0: garden.z0, z1: garden.z0 + bed },
    { x0: garden.x0, x1: garden.x1, z0: garden.z1 - bed, z1: garden.z1 },
    { x0: garden.x0, x1: garden.x0 + bed, z0: garden.z0 + bed, z1: garden.z1 - bed },
  ];
  const deck = { x0: garden.x0 + bed + 0.3, x1: garden.x1, z0: garden.z0 + bed + 0.3, z1: garden.z1 - bed - 0.3 };
  const dw = deck.x1 - deck.x0;
  const lawn = { x0: deck.x0 + 0.4, x1: deck.x0 + Math.max(1.5, dw * 0.42), z0: deck.z0 + 0.5, z1: deck.z1 - 0.5 };
  const pw = Math.min(5.2, dw * 0.42), pd = Math.min(5.2, (deck.z1 - deck.z0) - 0.8);
  const pergola = rect(deck.x1 - 0.4 - pw / 2, (deck.z0 + deck.z1) / 2, pw, pd);
  const lift = rect(sx0 + 2.4, d / 6, 4, 3);
  const acX = hw - m - 1.2;
  const ac = [rect(acX, d / 6, 2.2, 2.2), rect(acX, d / 6 - 2.6, 2.2, 2.2)];
  const solar: Rect[] = [];
  for (const cz of [-hd + m + 1.6, -hd + m + 3.6]) for (let x = sx0 + 0.6; x + 0.5 <= acX - 1.5; x += 1.3) solar.push(rect(x, cz, 1, 1.8));
  return { garden, deck, lawn, pergola, beds, lift, ac, solar };
}

/** Roof slab, parapet, plant and garden as vertex-coloured geometry + a separate glow mesh for the lights. */
export function buildRoof(w: number, d: number, y: number) {
  const g = new GeoBuilder(), glow = new GeoBuilder();
  const L = roofLayout(w, d);
  const top = y + 0.25;
  g.box(0, y, 0, w + 0.5, 0.25, d + 0.5, "#c9ced3", 0, "#a7adb3");
  for (const [cx, cz, ww, dd] of [[0, d / 2 + 0.12, w + 0.5, 0.2], [0, -d / 2 - 0.12, w + 0.5, 0.2], [w / 2 + 0.12, 0, 0.2, d + 0.5], [-w / 2 - 0.12, 0, 0.2, d + 0.5]] as const) g.box(cx, top, cz, ww, 0.9, dd, NAVY, 0, GOLD);
  // Plant zone.
  const box = (r: Rect, y0: number, h: number, c: string, t = c) => g.box((r.x0 + r.x1) / 2, y0, (r.z0 + r.z1) / 2, r.x1 - r.x0, h, r.z1 - r.z0, c, 0, t);
  box(L.lift, top, 2.4, "#d5d9dd", "#b4bbc1");
  for (const a of L.ac) { box(a, top, 1.4, "#b9c0c6", "#9aa3ab"); g.box((a.x0 + a.x1) / 2, top + 1.4, (a.z0 + a.z1) / 2, 1.2, 0.05, 1.2, "#3a4048"); }
  for (const s of L.solar) { box(s, top, 0.12, "#8f989f"); box({ x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 }, top + 0.12, 0.1, "#2f4f6e", "#3c6a93"); }
  // Garden: planted beds with trees and shrubs.
  const timber = "#8b6a4a", soil = "#5b4636";
  for (const b of L.beds) box(b, top, 0.55, timber, soil);
  const leaf = ["#4f8a4a", "#5f9a4d", "#6fa851", "#3f7a48", "#7cad5a"];
  let k = 0;
  for (const b of L.beds.slice(0, 2)) {
    const cz = (b.z0 + b.z1) / 2;
    for (let x = b.x0 + 1.4; x < b.x1 - 0.6; x += 1.6, k++) {
      if (k % 2 === 0) {
        g.box(x, top + 0.55, cz, 0.16, 1.4, 0.16, "#6e5440");
        g.blob(x, top + 2.3, cz, 0.95, 0.85, leaf[k % leaf.length]!);
      } else g.blob(x, top + 0.8, cz, 0.5, 0.7, leaf[(k + 2) % leaf.length]!, 0);
    }
  }
  const wb = L.beds[2]!;
  for (let z = wb.z0 + 0.7; z < wb.z1 - 0.4; z += 1.3, k++) g.blob((wb.x0 + wb.x1) / 2, top + 0.8, z, 0.5, 0.7, leaf[k % leaf.length]!, 0);
  // Deck, lawn, loungers.
  box(L.deck, top, 0.12, "#a07c58", "#b48d66");
  const dt = top + 0.12;
  box(L.lawn, dt, 0.05, "#6f9c4e", "#7fb45a");
  const lz = (L.lawn.z0 + L.lawn.z1) / 2, lx = (L.lawn.x0 + L.lawn.x1) / 2;
  for (const dz of [-1, 1]) {
    g.box(lx, dt + 0.05, lz + dz * 0.9, 1.9, 0.3, 0.7, "#eef0f2", 0, "#f6f3ec");
    g.box(lx - 0.8, dt + 0.35, lz + dz * 0.9, 0.3, 0.35, 0.7, "#eef0f2");
  }
  // Pergola lounge: posts, beams, slats, sofas, table, string lights.
  const P = L.pergola, ph = 2.6, oak = "#8a6446";
  for (const [x, z] of [[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]] as const) g.box(x, dt, z, 0.16, ph, 0.16, GRAPHITE);
  for (const z of [P.z0, P.z1]) g.box((P.x0 + P.x1) / 2, dt + ph, z, P.x1 - P.x0 + 0.4, 0.22, 0.12, oak);
  for (let x = P.x0 + 0.1; x <= P.x1 - 0.05; x += 0.45) g.box(x, dt + ph + 0.22, (P.z0 + P.z1) / 2, 0.07, 0.14, P.z1 - P.z0 + 0.4, oak);
  const pcx = (P.x0 + P.x1) / 2, pcz = (P.z0 + P.z1) / 2, pd = P.z1 - P.z0;
  for (const dz of [-1, 1]) {
    const sz = pcz + dz * (pd / 2 - 0.65);
    g.box(pcx, dt, sz, P.x1 - P.x0 - 1, 0.42, 0.75, "#3b4652", 0, "#d9d1c3");
    g.box(pcx, dt + 0.42, sz + dz * 0.3, P.x1 - P.x0 - 1, 0.4, 0.16, "#d9d1c3");
  }
  g.box(pcx, dt, pcz, 1.4, 0.42, 0.8, oak, 0, "#b48d66");
  for (const z of [P.z0, P.z1]) for (let x = P.x0 + 0.3; x < P.x1 - 0.1; x += 0.7) glow.box(x, dt + ph - 0.12, z, 0.09, 0.09, 0.09, "#ffd59a");
  // Bollard lights along the deck edges.
  for (const z of [L.deck.z0 + 0.15, L.deck.z1 - 0.15]) for (let x = L.deck.x0 + 0.6; x < L.deck.x1 - 0.3; x += 2.6) {
    g.box(x, dt, z, 0.12, 0.6, 0.12, GRAPHITE);
    glow.box(x, dt + 0.6, z, 0.14, 0.1, 0.14, "#ffe2b0");
  }
  return { solid: g.build(), glow: glow.build(), layout: L };
}

export const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
export const inside = (a: Rect, b: Rect) => a.x0 >= b.x0 - 1e-6 && a.x1 <= b.x1 + 1e-6 && a.z0 >= b.z0 - 1e-6 && a.z1 <= b.z1 + 1e-6;
