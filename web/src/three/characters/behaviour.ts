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
