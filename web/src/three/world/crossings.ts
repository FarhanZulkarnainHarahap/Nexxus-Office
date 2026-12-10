/**
 * Pedestrian zebra crossings (pure, unit-tested). Every junction arm has a zebra just outside the
 * junction box (ROAD_W/2 … ROAD_W/2 + CROSSWALK from the centre). Walkers on the block sidewalk
 * loops may cross to the neighbouring block:
 *   • they wait at the kerb until that road's vehicle light is red with enough red time left to
 *     get across, and no vehicle in the junction box is heading into that arm,
 *   • while anyone is on a zebra, vehicles may not commit to a turn into that arm
 *     (TrafficSim.crosswalks, checked in the traffic admission step).
 */
import { CROSSWALK, ROAD_W, SIDEWALK, type CityPlan } from "./cityPlan";
import { SIGNAL, armKey, signalState, type TrafficSim } from "./cityTraffic";
import type { Point, Route } from "./simulation";

export type Crossing = { key: string; junction: number; axis: "x" | "z"; centre: Point; across: Point; ends: [Point, Point]; length: number };

export { armKey };

const CYCLE = 2 * (SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed);

/** Seconds of red left for vehicles on `axis` (0 when green/yellow). */
export function redRemaining(junction: { offset: number }, axis: "x" | "z", t: number) {
  if (signalState(junction, axis, t) !== "red") return 0;
  const p = (((t + junction.offset) % CYCLE) + CYCLE) % CYCLE;
  const half = SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed;
  const local = axis === "x" ? p : (p - half + CYCLE) % CYCLE;
  return CYCLE - local;
}

/** Closest point of a closed route to `pt`: distance along the route and lateral distance. */
export function nearestOnRoute(route: Route, pt: Point) {
  let best = { d: 0, dist: Infinity, point: route.points[0]! as Point };
  let acc = 0;
  route.points.forEach((a, i) => {
    const b = route.points[(i + 1) % route.points.length]!;
    const len = route.lengths[i]!;
    const t = len > 0 ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * (b[0] - a[0]) + (pt[1] - a[1]) * (b[1] - a[1])) / (len * len))) : 0;
    const q: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const dist = Math.hypot(pt[0] - q[0], pt[1] - q[1]);
    if (dist < best.dist) best = { d: acc + t * len, dist, point: q };
    acc += len;
  });
  return best;
}

export type LoopEntry = { d: number; crossing: Crossing; from: 0 | 1; toLoop: number; toD: number; toPoint: Point; fromPoint: Point };

/** Crossings whose both kerbs sit on a sidewalk loop, plus per-loop entry points (both directions). */
export function buildCrossings(plan: CityPlan, snap = 1.2) {
  const crossings: Crossing[] = [];
  const entries: LoopEntry[][] = plan.walkLoops.map(() => []);
  const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const reach = ROAD_W / 2 + CROSSWALK / 2, half = ROAD_W / 2 + SIDEWALK / 2;
  const snapTo = (pt: Point) => {
    let best: { loop: number; d: number; dist: number; point: Point } | null = null;
    plan.walkLoops.forEach((r, i) => {
      const n = nearestOnRoute(r, pt);
      if (n.dist < snap && (!best || n.dist < best.dist)) best = { loop: i, ...n };
    });
    return best as { loop: number; d: number; dist: number; point: Point } | null;
  };
  for (const j of plan.junctions) {
    for (const dir of dirs) {
      const centre: Point = [j.x + dir[0] * reach, j.z + dir[1] * reach];
      const across: Point = [-dir[1], dir[0]];
      const ends: [Point, Point] = [[centre[0] - across[0] * half, centre[1] - across[1] * half], [centre[0] + across[0] * half, centre[1] + across[1] * half]];
      const s0 = snapTo(ends[0]), s1 = snapTo(ends[1]);
      if (!s0 || !s1 || s0.loop === s1.loop) continue;
      const c: Crossing = { key: armKey(j.id, dir), junction: j.id, axis: dir[0] !== 0 ? "x" : "z", centre, across, ends, length: 2 * half };
      crossings.push(c);
      entries[s0.loop]!.push({ d: s0.d, crossing: c, from: 0, toLoop: s1.loop, toD: s1.d, toPoint: s1.point, fromPoint: s0.point });
      entries[s1.loop]!.push({ d: s1.d, crossing: c, from: 1, toLoop: s0.loop, toD: s0.d, toPoint: s0.point, fromPoint: s1.point });
    }
  }
  return { crossings, entries };
}

/** May a pedestrian step onto this zebra now (needs `seconds` to get across)? */
export function mayCross(sim: TrafficSim, c: Crossing, seconds: number) {
  const j = sim.junctions[c.junction];
  if (!j || redRemaining(j, c.axis, sim.t) < seconds + 1) return false;
  // nothing in the junction box heading into this arm (it would drive through the zebra)
  for (const o of sim.vehicles) {
    if (o.box !== c.junction || o.turn < 0) continue;
    const exit = sim.pieces[o.turn]!.dir;
    if (armKey(c.junction, exit) === c.key) return false;
  }
  return true;
}

/** Kerb height along a crossing: on the road between the kerbs, on the pavement outside them. */
export function onRoad(c: Crossing, x: number, z: number) {
  return Math.abs((x - c.centre[0]) * c.across[0] + (z - c.centre[1]) * c.across[1]) < ROAD_W / 2;
}

/** Did a walker moving from loop distance `a` to `b` (wrapping at the loop end) pass `target`? */
export function passedOnLoop(a: number, b: number, target: number) {
  return b >= a ? target > a && target <= b : target > a || target <= b;
}
