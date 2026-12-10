/**
 * Pure NPC behaviour rules (Phase 7), kept free of React/three so they are unit-tested:
 *   • where a character leaves a floor (elevator, or the L1 entrance when going home) and arrives from,
 *   • which work micro-activities a seated character cycles through, driven by REAL agent signals
 *     (streaming output → typing; working without output yet → reading the monitor / thinking;
 *     a task that just failed → more thinking), never inventing work,
 *   • who chats with whom during shared breaks (coffee, lounge) and whose turn it is to speak.
 */
import type { Floor } from "@/types/api";
import type { Vec2 } from "../systems/navigation";

/** Inside the L1 entrance doors (matches the HQ exterior's lobby position: reception x, clamped). */
export function entrancePoint(floor: Pick<Floor, "width" | "depth" | "rooms">): Vec2 | null {
  const r = floor.rooms.find((x) => x.kind === "reception");
  if (!r) return null;
  return [Math.max(-floor.width / 2 + 6, Math.min(floor.width / 2 - 6, r.x)), -floor.depth / 2 + 0.6];
}

/**
 * Where a character walks to before disappearing from `floor`: going home from the ground floor → the
 * entrance; anything else (another floor, or home from an upper floor) → the elevator.
 */
export function exitPoint(goingHome: boolean, isGround: boolean, entrance: Vec2 | null, elevator: Vec2 | null): Vec2 | null {
  if (goingHome && isGround && entrance) return entrance;
  return elevator ?? entrance;
}

/** Where a character appears when it comes onto `floor` (mirror of exitPoint). */
export const entryPoint = (fromHome: boolean, isGround: boolean, entrance: Vec2 | null, elevator: Vec2 | null) => exitPoint(fromHome, isGround, entrance, elevator);

export type WorkSignals = {
  /** Status is WORKING (a real task is running). */
  real: boolean;
  /** Real activity clip from the backend (typing | mouse | reading | writing | meeting). */
  clip: string;
  /** Output is streaming right now (task:progress within the last few seconds). */
  streaming: boolean;
  /** The employee's last task failed recently. */
  failed: boolean;
};

/** Weights for the seated work micro-activities. */
export function workWeights(s: WorkSignals): Record<"typing" | "mouse" | "monitor_read" | "thinking", number> {
  const w = { typing: 5, mouse: 2, monitor_read: 2, thinking: 1 };
  if (s.real && s.clip === "mouse") w.mouse = 5;
  if (s.real && (s.clip === "reading" || s.clip === "writing")) w.monitor_read = 4;
  if (s.real && !s.streaming) {
    // processing (model call in flight, nothing written yet): look at the monitor / think
    w.typing = 1;
    w.monitor_read += 4;
    w.thinking += 2;
  } else if (s.real && s.streaming) {
    w.typing += 4;
  }
  if (s.failed) {
    w.thinking += 4;
    w.monitor_read += 2;
  }
  return w;
}

export type Social = { id: string; pos: Vec2; kind: "coffee" | "rest" };
export type ChatRole = { with: Vec2; first: boolean };

/**
 * Pairs up employees on a shared break that stand/sit close to each other (greedy, nearest first).
 * Only the same kind of break pairs up (coffee with coffee, lounge with lounge).
 */
export function socialPairs(list: Social[], maxDist = 3.2): Map<string, ChatRole> {
  const out = new Map<string, ChatRole>();
  const cand: { a: Social; b: Social; d: number }[] = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]!, b = list[j]!;
    if (a.kind !== b.kind) continue;
    const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);
    if (d > 0.3 && d <= maxDist) cand.push({ a, b, d });
  }
  cand.sort((x, y) => x.d - y.d || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  for (const { a, b } of cand) {
    if (out.has(a.id) || out.has(b.id)) continue;
    const first = a.id < b.id;
    out.set(a.id, { with: b.pos, first });
    out.set(b.id, { with: a.pos, first: !first });
  }
  return out;
}

/** Turn-taking: alternating turns of 4–7 s; the partner listens while one speaks. */
export function speaking(t: number, first: boolean, seed = 0): boolean {
  let at = 0, turn = 0;
  for (;;) {
    const len = 4 + ((Math.sin((turn + 1) * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1 * 3;
    if (t < at + len) return (turn % 2 === 0) === first;
    at += len;
    turn++;
  }
}

/** Clip for a chatting character: seated speakers gesture (meeting), seated listeners lean back. */
export const chatClip = (seated: boolean, speaks: boolean) => (seated ? (speaks ? "meeting" : "resting") : speaks ? "talking" : "listening");

/**
 * Colleague worth a glance: the nearest other character within `maxDist` m, at least 0.4 m away and
 * in front (within ~70° of the heading). Positions are floor-local (x, y = world z).
 */
export function glanceTarget(selfId: string, pos: { x: number; y: number }, yaw: number, positions: Map<string, { x: number; y: number }>, maxDist = 3) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let best: { x: number; y: number } | null = null, bestD = maxDist;
  for (const [id, p] of positions) {
    if (id === selfId) continue;
    const dx = p.x - pos.x, dz = p.y - pos.y, d = Math.hypot(dx, dz);
    if (d < bestD && d > 0.4 && (dx * fx + dz * fz) / d > 0.35) { bestD = d; best = p; }
  }
  return best;
}

/**
 * Walking speed to aim for (m/s): full speed on straights, slower while the heading still has to swing
 * towards the next waypoint (`headingCos` = cos of the angle between them), easing down over the last
 * metre so the character arrives instead of stopping dead. Acceleration itself is applied by the caller.
 */
export function desiredWalkSpeed(base: number, remaining: number, headingCos: number) {
  const arrive = Math.max(0.3, Math.min(1, remaining / 1.1));
  const corner = headingCos > 0.8 ? 1 : headingCos > 0.2 ? 0.55 + 0.45 * ((headingCos - 0.2) / 0.6) : 0.4;
  return base * Math.min(arrive, corner);
}

/** Moves `v` towards `target` by at most `rate·dt` (linear acceleration / braking). */
export const accelerate = (v: number, target: number, dt: number, up = 3, down = 4) =>
  target > v ? Math.min(target, v + up * dt) : Math.max(target, v - down * dt);

/** Playback rate of the walk/run clip for a ground speed, so the stride matches (limited foot sliding). */
export const strideRate = (speed: number, base: number) => Math.max(0.45, Math.min(1.15, speed / base));

/**
 * The nearest character in my way: within `reach` m, ahead (within ~55° of the heading) and within 0.6 m of
 * the walking line. `lateral` is the other's signed offset across my heading (+ = to my left, the
 * character's +X side). Positions are floor-local (x, y = world z).
 */
export function inTheWay(selfId: string, pos: { x: number; y: number }, yaw: number, positions: Map<string, { x: number; y: number }>, reach = 1.1) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let best: { id: string; d: number; lateral: number } | null = null;
  for (const [id, p] of positions) {
    if (id === selfId) continue;
    const dx = p.x - pos.x, dz = p.y - pos.y, d = Math.hypot(dx, dz);
    if (d < 0.05 || d > reach || (dx * fx + dz * fz) / d < 0.57) continue;
    const lateral = dx * fz - dz * fx;
    if (Math.abs(lateral) > 0.6) continue; // beside the walking line (e.g. seated at the next desk), not in the way
    if (!best || d < best.d) best = { id, d, lateral };
  }
  return best;
}

/**
 * How to pass someone in the way: both step aside (away from the other's side, to the left when dead
 * ahead, the Indonesian keep-left habit). Between two walkers the higher id also slows down so the two never
 * stall face to face; a walker always yields to someone standing still, stopping 0.5 m short.
 * Returns a speed factor and a sidestep direction (+1 = my left, −1 = my right).
 */
export function giveWay(selfId: string, other: { id: string; d: number; lateral: number }, otherWalking = true) {
  const side = Math.abs(other.lateral) < 0.08 ? 1 : other.lateral > 0 ? -1 : 1;
  // someone standing still never moves out of the way, so the walker always yields to them
  const yields = !otherWalking || selfId > other.id;
  const close = Math.max(0, Math.min(1, (other.d - 0.5) / 0.6));
  return { speed: yields ? (close <= 0 ? 0 : 0.2 + 0.8 * close) : 0.75 + 0.25 * close, side };
}

/** Standing fidgets (one-shot clips) for characters idling or waiting without a routine. */
export const FIDGETS = ["idle_shift", "idle_look", "idle_watch", "idle_stretch"] as const;

/** Next fidget and the pause before it (8–16 s), from a per-character seed so crowds don't move in sync. */
export function nextFidget(seed: number, count: number) {
  const h = (Math.sin((count + 1) * 78.233 + seed * 12.9898) * 43758.5453) % 1;
  const u = (h + 1) % 1;
  return { clip: FIDGETS[Math.floor(u * FIDGETS.length) % FIDGETS.length]!, wait: 8 + ((u * 7.31) % 1) * 8 };
}

/** A stretch at the desk replaces the next micro-activity ~12 % of the time, only while no real task output is streaming. */
export const deskStretch = (streaming: boolean, roll: number) => !streaming && roll < 0.12;

/** Nav-grid cell indices within `radius` m of a floor-local point (treated as blocked when re-planning around someone). */
export function cellsAround(g: { cols: number; rows: number; x0: number; z0: number }, x: number, z: number, radius = 0.4, cell = 0.2) {
  const out: number[] = [];
  const c0 = Math.floor((x - g.x0) / cell), r0 = Math.floor((z - g.z0) / cell), n = Math.ceil(radius / cell);
  for (let dr = -n; dr <= n; dr++) for (let dc = -n; dc <= n; dc++) {
    const c = c0 + dc, r = r0 + dr;
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
    const px = g.x0 + (c + 0.5) * cell, pz = g.z0 + (r + 0.5) * cell;
    if (Math.hypot(px - x, pz - z) <= radius + cell * 0.5) out.push(r * g.cols + c);
  }
  return out;
}

/** A detour is worth taking when it isn't absurdly longer than the blocked route (≤ 2× + 4 m). */
export const detourOk = (detour: number, remaining: number) => detour <= remaining * 2 + 4;

/**
 * Two waypoints that walk round someone standing in the way: beside them (on the side I already stepped
 * to) and 0.7 m past them, for each lateral clearance to try (widest first).
 */
export function bypassPoints(blocker: { x: number; y: number }, yaw: number, self: { x: number; y: number }, offsets = [0.55, 0.48, 0.42]): [number, number][][] {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = fz, lz = -fx; // forward, my left
  const side = (self.x - blocker.x) * lx + (self.y - blocker.y) * lz >= 0 ? 1 : -1;
  return offsets.map((o) => {
    const bx = blocker.x + lx * side * o, bz = blocker.y + lz * side * o;
    return [[bx, bz], [bx + fx * 0.7, bz + fz * 0.7]];
  });
}
