/**
 * Road-following city traffic (pure, deterministic, fixed-step). Decorative only: never issues AI jobs or
 * writes employee state. Metres / seconds. Left-hand traffic (the default HQ is in Jakarta).
 *
 * Network: one lane per direction on every grid road. Lanes run stop-line to stop-line; at each junction
 * pre-built "turn" pieces (straight / near turn / far turn) connect an approach lane to an exit lane.
 * Rules: car following with a hard minimum gap, signals (green → yellow → all-red per axis),
 * yellow dilemma-zone handling, junction-box conflict checks (far turns yield to oncoming traffic),
 * no entering a junction without room on the exit lane (no gridlock), spawn at map edges, despawn on exit.
 */
import { LANE_OFFSET, ROAD_W, STOP_OFFSET, rng, type CityPlan } from "./cityPlan";

export type V2 = [number, number];
export type Movement = "straight" | "near" | "far";
export type Piece = {
  id: number;
  kind: "lane" | "turn";
  a: V2; b: V2; c?: V2; // c = quadratic Bézier control (turns)
  length: number;
  lut?: number[]; // cumulative arc length at 16 equal t steps (turns)
  dir: V2; // lane direction (lanes) / exit direction (turns)
  axis: "x" | "z";
  /** lanes: junction id at the end (−1 = map edge → despawn). turns: their junction. */
  junction: number;
  /** lanes: turn piece ids available at the end. */
  turns: number[];
  /** turns: approach lane, exit lane, movement. */
  from?: number; to?: number; movement?: Movement; approachDir?: V2;
  entry: boolean; // lane begins at the map edge
};
export type VehicleKind = 0 | 1 | 2; // suv, cargo truck, bus
export const VEHICLE_LENGTH: Record<VehicleKind, number> = { 0: 4.7, 1: 6.6, 2: 11.5 };
export type CityVehicle = {
  id: number; kind: VehicleKind; length: number;
  piece: number; s: number; speed: number; desired: number;
  plan: number[]; // upcoming piece ids
  committed: boolean; // allowed through the junction at the end of the current approach lane
  box: number; // junction id occupied (−1 none)
  turn: number; // turn piece taken through `box`
  hold: boolean; // must stop at the current stop line this step
  /** Body paint index (kept when a parked car joins traffic); default derives from id. */
  paint?: number;
};
export type TrafficSim = {
  t: number; pieces: Piece[]; vehicles: CityVehicle[]; nextId: number; spawnClock: number; target: number; rand: () => number; junctions: CityPlan["junctions"]; exited: number; spawned: number;
  /** Pedestrians currently on each zebra (key: armKey) — vehicles don't turn into an occupied arm. */
  crosswalks: Map<string, number>;
};

/** Key of the crosswalk on the arm leaving junction `j` in direction `dir`. */
export const armKey = (j: number, dir: readonly [number, number]) => `${j}:${dir[0]},${dir[1]}`;

export const MIN_GAP = 2;
const ACCEL = 1.8, BRAKE = 3.2, YELLOW_BRAKE = 4;
export const SIGNAL = { green: 14, yellow: 3, allRed: 2 };
const CYCLE = 2 * (SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed);

export function signalState(junction: { offset: number }, axis: "x" | "z", t: number): "green" | "yellow" | "red" {
  const p = (((t + junction.offset) % CYCLE) + CYCLE) % CYCLE;
  const half = SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed;
  const local = axis === "x" ? p : (p - half + CYCLE) % CYCLE;
  if (local < SIGNAL.green) return "green";
  if (local < SIGNAL.green + SIGNAL.yellow) return "yellow";
  return "red";
}

const left = (d: V2): V2 => [d[1], -d[0]]; // left of heading for a y-up, right-handed world

export function buildNetwork(plan: CityPlan): Piece[] {
  const pieces: Piece[] = [];
  const E = plan.extent;
  const junctionAt = new Map(plan.junctions.map((j) => [`${j.x},${j.z}`, j.id]));
  /** lane id keyed by `${junction or edge}:${dir}` for the lane LEAVING a junction / ENTERING it. */
  const leaving = new Map<string, number>(), arriving = new Map<string, number>();
  const roads: { fixed: number; axis: "x" | "z"; stations: number[] }[] = [
    ...plan.xs.map((x) => ({ fixed: x, axis: "z" as const, stations: [-E, ...plan.zs, E] })),
    ...plan.zs.map((z) => ({ fixed: z, axis: "x" as const, stations: [-E, ...plan.xs, E] })),
  ];
  for (const road of roads) {
    for (const sgn of [1, -1]) {
      const dir: V2 = road.axis === "x" ? [sgn, 0] : [0, sgn];
      const off = left(dir).map((v) => v * LANE_OFFSET) as V2;
      const st = sgn > 0 ? road.stations : [...road.stations].reverse();
      for (let k = 0; k < st.length - 1; k++) {
        const s0 = st[k]!, s1 = st[k + 1]!;
        const startJ = k === 0 ? -1 : junctionAt.get(road.axis === "x" ? `${s0},${road.fixed}` : `${road.fixed},${s0}`)!;
        const endJ = k + 1 === st.length - 1 ? -1 : junctionAt.get(road.axis === "x" ? `${s1},${road.fixed}` : `${road.fixed},${s1}`)!;
        const p0 = s0 + (startJ >= 0 ? sgn * STOP_OFFSET : 0), p1 = s1 - (endJ >= 0 ? sgn * STOP_OFFSET : 0);
        const a: V2 = road.axis === "x" ? [p0 + off[0], road.fixed + off[1]] : [road.fixed + off[0], p0 + off[1]];
        const b: V2 = road.axis === "x" ? [p1 + off[0], road.fixed + off[1]] : [road.fixed + off[0], p1 + off[1]];
        const id = pieces.length;
        pieces.push({ id, kind: "lane", a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]), dir, axis: road.axis, junction: endJ, turns: [], entry: startJ < 0 });
        if (startJ >= 0) leaving.set(`${startJ}:${dir}`, id);
        if (endJ >= 0) arriving.set(`${endJ}:${dir}`, id);
      }
    }
  }
  const dirs: V2[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const j of plan.junctions) {
    for (const din of dirs) {
      const inId = arriving.get(`${j.id}:${din}`);
      if (inId === undefined) continue;
      for (const dout of dirs) {
        if (dout[0] === -din[0] && dout[1] === -din[1]) continue; // no U-turns
        const outId = leaving.get(`${j.id}:${dout}`);
        if (outId === undefined) continue;
        const lin = pieces[inId]!, lout = pieces[outId]!;
        const straight = dout[0] === din[0] && dout[1] === din[1];
        const l = left(din);
        const movement: Movement = straight ? "straight" : dout[0] === l[0] && dout[1] === l[1] ? "near" : "far";
        const a = lin.b, b = lout.a;
        const id = pieces.length;
        if (straight) {
          pieces.push({ id, kind: "turn", a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]), dir: dout, axis: lin.axis, junction: j.id, turns: [], from: inId, to: outId, movement, approachDir: din, entry: false });
        } else {
          const c: V2 = din[0] !== 0 ? [b[0], a[1]] : [a[0], b[1]];
          const lut = [0];
          let prev = bez(a, c, b, 0);
          for (let i = 1; i <= 16; i++) { const p = bez(a, c, b, i / 16); lut.push(lut[i - 1]! + Math.hypot(p[0] - prev[0], p[1] - prev[1])); prev = p; }
          pieces.push({ id, kind: "turn", a, b, c, lut, length: lut[16]!, dir: dout, axis: lin.axis, junction: j.id, turns: [], from: inId, to: outId, movement, approachDir: din, entry: false });
        }
        lin.turns.push(id);
      }
    }
  }
  return pieces;
}

function bez(a: V2, c: V2, b: V2, t: number): V2 {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}

/** World pose of a point `s` metres along a piece: position and yaw (rotation about +y, model faces +z). */
export function piecePose(p: Piece, s: number) {
  const d = Math.max(0, Math.min(p.length, s));
  if (!p.c || !p.lut) {
    const t = p.length > 0 ? d / p.length : 0;
    return { x: p.a[0] + (p.b[0] - p.a[0]) * t, z: p.a[1] + (p.b[1] - p.a[1]) * t, yaw: Math.atan2(p.b[0] - p.a[0], p.b[1] - p.a[1]) };
  }
  let i = 1;
  while (i < 16 && p.lut[i]! < d) i++;
  const l0 = p.lut[i - 1]!, l1 = p.lut[i]!;
  const t = (i - 1 + (l1 > l0 ? (d - l0) / (l1 - l0) : 0)) / 16;
  const [x, z] = bez(p.a, p.c, p.b, t);
  const u = 1 - t;
  const dx = 2 * u * (p.c[0] - p.a[0]) + 2 * t * (p.b[0] - p.c[0]), dz = 2 * u * (p.c[1] - p.a[1]) + 2 * t * (p.b[1] - p.c[1]);
  return { x, z, yaw: Math.atan2(dx, dz) };
}

export function createTrafficSim(plan: CityPlan, target = 28, seed = plan.seed ^ 0x5eed, prewarm = 60): TrafficSim {
  const sim: TrafficSim = { t: 0, pieces: buildNetwork(plan), vehicles: [], nextId: 1, spawnClock: 0, target: Math.max(0, Math.min(80, Math.floor(target))), rand: rng(seed), junctions: plan.junctions, exited: 0, spawned: 0, crosswalks: new Map() };
  // Seed vehicles spread over interior lanes, then let the simulation settle.
  const lanes = sim.pieces.filter((p) => p.kind === "lane" && p.length > 20);
  for (let k = 0; k < sim.target && lanes.length; k++) {
    const lane = lanes[Math.floor(sim.rand() * lanes.length)]!;
    const kind = pickKind(sim.rand);
    const L = VEHICLE_LENGTH[kind];
    const s = L / 2 + sim.rand() * Math.max(0, lane.length - L - STOP_OFFSET);
    if (sim.vehicles.some((v) => v.piece === lane.id && Math.abs(v.s - s) < (v.length + L) / 2 + MIN_GAP + 2)) continue;
    addVehicle(sim, lane.id, s, kind);
  }
  for (let i = 0; i < prewarm * 20; i++) stepTrafficSim(sim, 0.05);
  return sim;
}

function pickKind(r: () => number): VehicleKind {
  const x = r();
  return x < 0.74 ? 0 : x < 0.9 ? 1 : 2;
}

/** Adds a vehicle at `s` on a lane (spawns and parking-lot hand-offs). Returns it. */
export function addVehicle(sim: TrafficSim, piece: number, s: number, kind: VehicleKind, paint?: number) {
  const v: CityVehicle = { paint, id: sim.nextId++, kind, length: VEHICLE_LENGTH[kind], piece, s, speed: 0, desired: kind === 2 ? 7 : kind === 1 ? 8 : 8.5 + sim.rand() * 3, plan: [], committed: false, box: -1, turn: -1, hold: false };
  planAhead(sim, v);
  sim.vehicles.push(v);
  sim.spawned++;
  return v;
}

/** When on a lane that ends at a junction, choose the movement (60 % straight, 20 % each turn). */
function planAhead(sim: TrafficSim, v: CityVehicle) {
  const p = sim.pieces[v.piece]!;
  if (p.kind !== "lane" || v.plan.length) return;
  if (p.junction < 0 || !p.turns.length) return; // exit lane
  const turns = p.turns.map((id) => sim.pieces[id]!);
  const roll = sim.rand();
  const want: Movement = roll < 0.6 ? "straight" : roll < 0.8 ? "near" : "far";
  const t = turns.find((x) => x.movement === want) ?? turns[0]!;
  v.plan = [t.id, t.to!];
}

/** Rear position (from the lane start) of the last vehicle on a piece, or the piece length if empty. */
function freeSpace(sim: TrafficSim, pieceId: number, byPiece: Map<number, CityVehicle[]>) {
  let min = sim.pieces[pieceId]!.length;
  for (const o of byPiece.get(pieceId) ?? []) min = Math.min(min, o.s - o.length / 2);
  return min;
}

function mayEnter(sim: TrafficSim, v: CityVehicle, turn: Piece, byPiece: Map<number, CityVehicle[]>): boolean {
  // Room on the exit lane for this vehicle plus everything already in the box heading there.
  let used = 0;
  for (const o of sim.vehicles) {
    if (o === v || o.box !== turn.junction || o.turn < 0) continue;
    const ot = sim.pieces[o.turn]!;
    const sameApproach = ot.approachDir![0] === turn.approachDir![0] && ot.approachDir![1] === turn.approachDir![1];
    const opposite = ot.approachDir![0] === -turn.approachDir![0] && ot.approachDir![1] === -turn.approachDir![1];
    if (ot.to === turn.to) { if (!sameApproach) return false; used += o.length + MIN_GAP; }
    if (sameApproach) continue;
    if (!opposite) return false; // cross traffic still clearing the box (all-red straggler)
    if (turn.movement === "far" || ot.movement === "far") return false;
  }
  if (freeSpace(sim, turn.to!, byPiece) - used < v.length + MIN_GAP + 0.5) return false;
  if ((sim.crosswalks.get(armKey(turn.junction, turn.dir)) ?? 0) > 0) return false; // pedestrians on the zebra
  if (turn.movement === "far") {
    // Yield to oncoming traffic that is close to its stop line and moving (or about to enter).
    for (const o of sim.vehicles) {
      const op = sim.pieces[o.piece]!;
      if (op.kind !== "lane" || op.junction !== turn.junction) continue;
      if (op.dir[0] !== -turn.approachDir![0] || op.dir[1] !== -turn.approachDir![1]) continue;
      const toLine = op.length - (o.s + o.length / 2);
      if (toLine < 28 && (o.speed > 1 || o.committed)) return false;
    }
  }
  return true;
}

/** Advance the simulation by `dt` (call with a fixed step ≤ 0.1 s). Deterministic for a given seed. */
export function stepTrafficSim(sim: TrafficSim, dt: number) {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) return;
  const { pieces } = sim;
  const byPiece = new Map<number, CityVehicle[]>();
  for (const v of sim.vehicles) { const l = byPiece.get(v.piece); if (l) l.push(v); else byPiece.set(v.piece, [v]); }

  // 1. Junction admission (sequential, so two conflicting vehicles can't both enter in one step).
  for (const v of sim.vehicles) {
    v.hold = false;
    const p = pieces[v.piece]!;
    if (p.kind !== "lane" || p.junction < 0 || v.committed || !v.plan.length) continue;
    const front = v.s + v.length / 2, stop = p.length - 0.3;
    if (stop - front > 40) continue;
    const turn = pieces[v.plan[0]!]!;
    const j = sim.junctions[p.junction]!;
    const light = signalState(j, p.axis, sim.t);
    const canStop = (v.speed * v.speed) / (2 * YELLOW_BRAKE) < stop - front;
    let ok = light === "green" || (light === "yellow" && !canStop);
    if (ok) ok = mayEnter(sim, v, turn, byPiece);
    const commit = () => { v.committed = true; v.box = p.junction; v.turn = turn.id; };
    if (front >= stop - 0.01) { if (ok || front > stop + 0.01) commit(); }
    else if (ok && stop - front < Math.max(1, v.speed * dt * 2)) commit();
    v.hold = !ok && !v.committed;
  }

  // 2. Gaps from the previous state (leaders along the planned path, and the stop line when held).
  const moves = sim.vehicles.map((v) => {
    let gap = Infinity, acc = 0;
    const path = [v.piece, ...v.plan];
    for (let k = 0; k < path.length && acc < 70; k++) {
      const pid = path[k]!;
      const piece = pieces[pid]!;
      // Sibling turns from the same approach share their first metres with this one.
      const shared = piece.kind === "turn" ? pieces[piece.from!]!.turns : [pid];
      for (const sid of shared) for (const o of byPiece.get(sid) ?? []) {
        if (o === v || (sid !== pid && o.s > 10)) continue;
        const along = k === 0 ? o.s - v.s : acc + o.s;
        if (k === 0 && along <= 0) continue;
        gap = Math.min(gap, along - (v.length + o.length) / 2 - MIN_GAP);
      }
      acc += k === 0 ? pieces[pid]!.length - v.s : pieces[pid]!.length;
    }
    const p = pieces[v.piece]!;
    if (v.hold) gap = Math.min(gap, p.length - 0.3 - (v.s + v.length / 2));
    if (p.kind === "lane" && p.junction >= 0 && !v.plan.length) gap = Math.min(gap, p.length - (v.s + v.length / 2)); // unplanned: stop at line
    const safe = Math.sqrt(Math.max(0, 2 * BRAKE * gap));
    const target = Math.min(v.desired, safe);
    const speed = Math.max(0, Math.min(target, v.speed + ACCEL * dt));
    return Math.min(speed * dt, Math.max(0, gap));
  });

  // 3. Move along pieces; despawn on map exit.
  const keep: CityVehicle[] = [];
  sim.vehicles.forEach((v, i) => {
    const travel = moves[i]!;
    v.speed = travel / dt;
    v.s += travel;
    let alive = true;
    while (v.s > pieces[v.piece]!.length) {
      const over = v.s - pieces[v.piece]!.length;
      const next = v.plan.shift();
      if (next === undefined) { alive = false; break; }
      v.piece = next; v.s = over;
      if (pieces[next]!.kind === "lane") { v.committed = false; planAhead(sim, v); }
    }
    const p = pieces[v.piece]!;
    if (alive && p.kind === "lane" && v.box >= 0 && !v.committed && v.s - v.length / 2 > 0) { v.box = -1; v.turn = -1; }
    if (alive && p.kind === "lane" && p.junction < 0 && v.s > p.length - v.length / 2 - 0.01) alive = false; // nose at the map edge
    if (alive) keep.push(v); else sim.exited++;
  });
  sim.vehicles = keep;

  // 4. Spawn at map edges to hold the target population.
  sim.spawnClock += dt;
  if (sim.spawnClock >= 1.1) {
    sim.spawnClock = 0;
    if (sim.vehicles.length < sim.target) {
      const entries = pieces.filter((p) => p.entry);
      const lane = entries[Math.floor(sim.rand() * entries.length)];
      if (lane) {
        const kind = pickKind(sim.rand), L = VEHICLE_LENGTH[kind];
        const occupied = sim.vehicles.filter((o) => o.piece === lane.id).reduce((m, o) => Math.min(m, o.s - o.length / 2), Infinity);
        if (occupied > L + MIN_GAP + 3) { addVehicle(sim, lane.id, L / 2, kind); sim.vehicles[sim.vehicles.length - 1]!.speed = 5; }
      }
    }
  }
  sim.t += dt;
}

export function vehiclePose(sim: TrafficSim, v: CityVehicle) {
  return piecePose(sim.pieces[v.piece]!, v.s);
}

export const ROAD_HALF = ROAD_W / 2;

// ───────────────────────── vehicle signals (lights) ─────────────────────────

/**
 * Turn indicator: +1 right, −1 left, 0 off. On from `warn` metres before a turning junction and
 * through the turn. Right/left from the turn's approach → exit directions (y-up: right of heading
 * (fx, fz) is (−fz, fx), i.e. vehicle-local −X since models drive along +Z).
 */
export function turnSignal(sim: TrafficSim, v: CityVehicle, warn = 30): -1 | 0 | 1 {
  const p = sim.pieces[v.piece]!;
  let turn: Piece | undefined;
  if (p.kind === "turn") turn = p;
  else if (p.junction >= 0 && v.plan.length && p.length - v.s < warn) turn = sim.pieces[v.plan[0]!];
  if (!turn || turn.kind !== "turn" || turn.movement === "straight" || !turn.approachDir) return 0;
  const [fx, fz] = turn.approachDir, [dx, dz] = turn.dir;
  const cross = fx * dz - fz * dx;
  return cross > 0.3 ? 1 : cross < -0.3 ? -1 : 0;
}

/**
 * Brake-light state per vehicle: on while decelerating harder than `decel` m/s² or standing
 * (waiting at a light / in a queue), held for `hold` s so lights don't flicker between frames.
 */
export function createBrakeTracker(decel = 0.8, hold = 0.5) {
  const last = new Map<number, { speed: number; until: number }>();
  let pruneAt = 0;
  return {
    update(sim: TrafficSim, dt: number) {
      for (const v of sim.vehicles) {
        const prev = last.get(v.id);
        const braking = v.speed < 0.2 || (prev != null && dt > 0 && (prev.speed - v.speed) / dt > decel);
        last.set(v.id, { speed: v.speed, until: braking ? sim.t + hold : prev?.until ?? -1 });
      }
      if (sim.t > pruneAt) {
        const alive = new Set(sim.vehicles.map((v) => v.id));
        for (const id of last.keys()) if (!alive.has(id)) last.delete(id);
        pruneAt = sim.t + 5;
      }
    },
    braking: (sim: TrafficSim, v: CityVehicle) => (last.get(v.id)?.until ?? -1) >= sim.t,
  };
}
