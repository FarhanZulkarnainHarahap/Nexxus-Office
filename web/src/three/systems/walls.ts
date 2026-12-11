/**
 * Pure wall derivation from room rectangles (no three.js / React): exterior edges are split into
 * solid and window spans, interior edges are deduplicated with their doors merged. A room door on an
 * exterior edge (e.g. Reception → the glass entrance lobby) cuts an opening in the facade wall.
 */
import type { Floor } from "@/types/api";

export const WALL_T = 0.2;

export type DoorSpec = { at: number; width: number };

/** Splits a wall of length `len` (centred) into solid spans around door openings. */
export function spans(len: number, doors: DoorSpec[]) {
  const cuts = [...doors].sort((a, b) => a.at - b.at);
  const out: [number, number][] = [];
  let cur = -len / 2;
  for (const d of cuts) {
    const a = Math.max(-len / 2, d.at - d.width / 2), b = Math.min(len / 2, d.at + d.width / 2);
    if (a - cur > 0.05) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (len / 2 - cur > 0.05) out.push([cur, len / 2]);
  return out;
}

type Edge = "north" | "south" | "east" | "west";
type WallSeg = { from: [number, number]; to: [number, number]; doors: DoorSpec[]; solid: boolean; railing?: boolean };

const round = (v: number) => Math.round(v * 100) / 100;

const SOLID_KINDS = new Set(["reception", "core", "restroom", "prayer", "server"]);

/**
 * Derives wall segments from room rectangles: exterior walls split into solid/window spans,
 * interior edges merged per line (shared and overlapping edges drawn once, every room's doors kept).
 */
export function deriveWalls(floor: Floor) {
  const W = floor.width / 2, D = floor.depth / 2, eps = 0.05;
  const interior: WallSeg[] = [];
  const lines = new Map<string, { horiz: boolean; coord: number; spans: { a: number; b: number; solid: boolean }[]; doors: { pos: number; width: number }[] }>();
  const exterior: Record<Edge, { a: number; b: number; solid: boolean; railing?: boolean }[]> = { north: [], south: [], east: [], west: [] };
  const exteriorDoors: Record<Edge, { pos: number; width: number }[]> = { north: [], south: [], east: [], west: [] };
  floor.rooms.forEach((r, idx) => {
    const x0 = r.x - r.width / 2, x1 = r.x + r.width / 2, z0 = r.z - r.depth / 2, z1 = r.z + r.depth / 2;
    const solid = r.wallMaterial === "solid";
    let doors = r.doors ?? [];
    if (!doors.length && !r.doors?.length) {
      // legacy rooms (no door data): one door on the edge nearest the floor centre
      const edge: Edge = Math.abs(z0) < Math.abs(z1) ? "north" : "south";
      doors = [{ edge, at: (r.x > 0 ? -1 : 1) * (r.width / 2 - 1.4), width: 1.1 }];
    }
    const edges: { e: Edge; from: [number, number]; to: [number, number]; ext: boolean }[] = [
      { e: "north", from: [x0, z0], to: [x1, z0], ext: Math.abs(z0 + D) < eps },
      { e: "south", from: [x0, z1], to: [x1, z1], ext: Math.abs(z1 - D) < eps },
      { e: "west", from: [x0, z0], to: [x0, z1], ext: Math.abs(x0 + W) < eps },
      { e: "east", from: [x1, z0], to: [x1, z1], ext: Math.abs(x1 - W) < eps },
    ];
    for (const ed of edges) {
      const horiz = ed.e === "north" || ed.e === "south";
      if (ed.ext) {
        exterior[ed.e].push({ a: horiz ? x0 : z0, b: horiz ? x1 : z1, solid: r.kind !== "terrace" && (solid || SOLID_KINDS.has(r.kind)), railing: r.kind === "terrace" });
        for (const d of doors) if (d.edge === ed.e && r.doors?.length) exteriorDoors[ed.e].push({ pos: (horiz ? r.x : r.z) + d.at, width: d.width });
        continue;
      }
      // Collinear edges of different rooms share one line; doors are kept in absolute line coordinates
      // so a door cut by one room is never closed by a neighbour's (longer or offset) door-less edge.
      const coord = horiz ? ed.from[1] : ed.from[0];
      const a = horiz ? x0 : z0, b = horiz ? x1 : z1;
      const key = `${horiz ? "h" : "v"}:${coord.toFixed(2)}`;
      let line = lines.get(key);
      if (!line) lines.set(key, (line = { horiz, coord, spans: [], doors: [] }));
      line.spans.push({ a, b, solid });
      for (const d of doors) if (d.edge === ed.e) line.doors.push({ pos: (a + b) / 2 + d.at, width: d.width });
      void idx;
    }
  });
  for (const line of lines.values()) {
    // split the line at every room boundary; a piece is solid if any room covering it is solid
    const cuts = [...new Set(line.spans.flatMap((sp) => [round(sp.a), round(sp.b)]))].sort((p, q) => p - q);
    const pieces: { a: number; b: number; solid: boolean }[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i]!, b = cuts[i + 1]!;
      const cover = line.spans.filter((sp) => sp.a <= a + 1e-6 && sp.b >= b - 1e-6);
      if (!cover.length) continue;
      const solidPiece = cover.some((sp) => sp.solid);
      const last = pieces.at(-1);
      if (last && last.solid === solidPiece && Math.abs(last.b - a) < 1e-6) last.b = b;
      else pieces.push({ a, b, solid: solidPiece });
    }
    for (const p of pieces) {
      const mid = (p.a + p.b) / 2;
      const segDoors = line.doors.filter((d) => d.pos + d.width / 2 > p.a + 1e-6 && d.pos - d.width / 2 < p.b - 1e-6).map((d) => ({ at: d.pos - mid, width: d.width }));
      const from: [number, number] = line.horiz ? [p.a, line.coord] : [line.coord, p.a];
      const to: [number, number] = line.horiz ? [p.b, line.coord] : [line.coord, p.b];
      interior.push({ from, to, doors: segDoors, solid: p.solid });
    }
  }
  // exterior edges: fill gaps (corridors) with window spans
  const ext: (WallSeg & { normal: [number, number] })[] = [];
  const h = WALL_T / 2;
  for (const e of ["north", "south", "west", "east"] as Edge[]) {
    const horiz = e === "north" || e === "south";
    const lo = horiz ? -W - h : -D - h, hi = horiz ? W + h : D + h;
    const fixed = e === "north" ? -D - h : e === "south" ? D + h : e === "west" ? -W - h : W + h;
    const normal: [number, number] = e === "north" ? [0, -1] : e === "south" ? [0, 1] : e === "west" ? [-1, 0] : [1, 0];
    const list = exterior[e].sort((p, q) => p.a - q.a);
    const pieces: { a: number; b: number; solid: boolean; railing?: boolean }[] = [];
    let cur = lo;
    for (const s of list) {
      if (s.a - cur > 0.05) pieces.push({ a: cur, b: s.a, solid: false });
      pieces.push({ a: Math.max(cur, s.a), b: s.b, solid: s.solid, railing: s.railing });
      cur = s.b;
    }
    if (hi - cur > 0.05) pieces.push({ a: cur, b: hi, solid: false });
    // merge neighbours with the same style
    const merged: typeof pieces = [];
    for (const p of pieces) {
      const last = merged.at(-1);
      if (last && last.solid === p.solid && Boolean(last.railing) === Boolean(p.railing) && Math.abs(last.b - p.a) < 0.01) last.b = p.b;
      else merged.push({ ...p });
    }
    for (const p of merged) {
      const from: [number, number] = horiz ? [p.a, fixed] : [fixed, p.a];
      const to: [number, number] = horiz ? [p.b, fixed] : [fixed, p.b];
      const mid = (p.a + p.b) / 2;
      const doors = p.railing ? [] : exteriorDoors[e].filter((d) => d.pos - d.width / 2 > p.a + 0.05 && d.pos + d.width / 2 < p.b - 0.05).map((d) => ({ at: d.pos - mid, width: d.width }));
      ext.push({ from, to, doors, solid: p.solid, railing: p.railing, normal });
    }
  }
  return { exterior: ext, interior };
}

