import { describe, it, expect } from "vitest";
import { createCityPlan, ROAD_W, SIDEWALK } from "@/three/world/cityPlan";
import { buildNetwork, createTrafficSim, piecePose, signalState, stepTrafficSim, MIN_GAP, SIGNAL, type TrafficSim } from "@/three/world/cityTraffic";
import { routePose } from "@/three/world/simulation";

const plan = createCityPlan({ hqWidth: 28, hqDepth: 18 });
const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const rect = (b: { x: number; z: number; w: number; d: number }) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });

describe("city plan", () => {
  it("is deterministic per seed and differs across seeds", () => {
    expect(createCityPlan({ hqWidth: 28, hqDepth: 18 })).toEqual(plan);
    expect(createCityPlan({ hqWidth: 28, hqDepth: 18, seed: 7 }).buildings).not.toEqual(plan.buildings);
    expect(() => createCityPlan({ hqWidth: NaN, hqDepth: 18 })).toThrow();
  });

  it("keeps the HQ block clear and every building off roads, sidewalks and other buildings", () => {
    const hq = plan.blocks.find((b) => b.kind === "hq")!;
    expect(hq.x0).toBeLessThan(-14);
    expect(hq.z1).toBeGreaterThan(9);
    expect(plan.buildings.length).toBeGreaterThan(40);
    for (const b of plan.buildings) {
      const r = rect(b);
      expect(overlaps(r, hq)).toBe(false);
      for (const x of plan.xs) expect(r.x1 <= x - ROAD_W / 2 - SIDEWALK + 1e-6 || r.x0 >= x + ROAD_W / 2 + SIDEWALK - 1e-6).toBe(true);
      for (const z of plan.zs) expect(r.z1 <= z - ROAD_W / 2 - SIDEWALK + 1e-6 || r.z0 >= z + ROAD_W / 2 + SIDEWALK - 1e-6).toBe(true);
      expect(b.h).toBeGreaterThan(3);
    }
    for (let i = 0; i < plan.buildings.length; i++) for (let j = i + 1; j < plan.buildings.length; j++) expect(overlaps(rect(plan.buildings[i]!), rect(plan.buildings[j]!))).toBe(false);
  });

  it("produces closed pedestrian loops and a closed monorail loop", () => {
    for (const loop of [...plan.walkLoops, plan.monorail]) {
      const a = routePose(loop, 0), b = routePose(loop, loop.length);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
    }
  });
});

describe("city traffic", () => {
  const pieces = buildNetwork(plan);

  it("builds a connected lane network with continuous joins", () => {
    for (const p of pieces) {
      expect(p.length).toBeGreaterThan(0);
      if (p.kind === "turn") {
        const from = pieces[p.from!]!, to = pieces[p.to!]!;
        expect(Math.hypot(from.b[0] - p.a[0], from.b[1] - p.a[1])).toBeLessThan(1e-9);
        expect(Math.hypot(to.a[0] - p.b[0], to.a[1] - p.b[1])).toBeLessThan(1e-9);
        const end = piecePose(p, p.length);
        expect(Math.hypot(end.x - p.b[0], end.z - p.b[1])).toBeLessThan(1e-6);
      }
    }
    // Every junction approach offers straight + both turns.
    for (const lane of pieces.filter((p) => p.kind === "lane" && p.junction >= 0)) expect(lane.turns.map((t) => pieces[t]!.movement).sort()).toEqual(["far", "near", "straight"]);
  });

  it("drives on the left", () => {
    const eastbound = pieces.find((p) => p.kind === "lane" && p.dir[0] === 1)!;
    // Heading +x, left is −z: the lane sits on the −z side of its road centre line.
    const road = plan.zs.reduce((best, z) => (Math.abs(z - eastbound.a[1]) < Math.abs(best - eastbound.a[1]) ? z : best));
    expect(eastbound.a[1]).toBeLessThan(road);
  });

  it("cycles signals green → yellow → red, never green on both axes", () => {
    const j = plan.junctions[0]!;
    for (let t = 0; t < 120; t += 0.25) {
      const x = signalState(j, "x", t), z = signalState(j, "z", t);
      expect(x === "green" && z === "green").toBe(false);
      expect(x !== "red" && z !== "red").toBe(false);
    }
    expect(signalState({ offset: 0 }, "x", SIGNAL.green + 0.5)).toBe("yellow");
  });

  it("keeps clearance, respects red lights and junction conflicts over ten simulated minutes", () => {
    const sim = createTrafficSim(plan, 30, 99, 0);
    let minLaneGap = Infinity, redRunners = 0, crossConflicts = 0, travelled = 0;
    const prevS = new Map<number, { piece: number; s: number }>();
    for (let step = 0; step < 12000; step++) {
      const before = new Map(sim.vehicles.map((v) => [v.id, { piece: v.piece, committed: v.committed }]));
      stepTrafficSim(sim, 0.05);
      for (const v of sim.vehicles) {
        const was = before.get(v.id);
        const p = sim.pieces[v.piece]!;
        // Entering a junction (approach lane → turn piece) must happen on green/yellow, after commitment.
        if (was && sim.pieces[was.piece]!.kind === "lane" && p.kind === "turn" && !was.committed) redRunners++;
        const prev = prevS.get(v.id);
        if (prev && prev.piece === v.piece) travelled += Math.max(0, v.s - prev.s);
        prevS.set(v.id, { piece: v.piece, s: v.s });
      }
      // Same-piece clearance.
      const byPiece = new Map<number, typeof sim.vehicles>();
      for (const v of sim.vehicles) byPiece.set(v.piece, [...(byPiece.get(v.piece) ?? []), v]);
      for (const list of byPiece.values()) {
        list.sort((a, b) => a.s - b.s);
        for (let i = 1; i < list.length; i++) minLaneGap = Math.min(minLaneGap, list[i]!.s - list[i - 1]!.s - (list[i]!.length + list[i - 1]!.length) / 2);
      }
      crossConflicts += countBoxConflicts(sim);
    }
    expect(minLaneGap).toBeGreaterThanOrEqual(MIN_GAP - 1e-6);
    expect(redRunners).toBe(0);
    expect(crossConflicts).toBe(0);
    expect(sim.exited).toBeGreaterThan(20); // vehicles leave the map...
    expect(sim.spawned).toBeGreaterThan(sim.exited); // ...and are replaced
    expect(sim.vehicles.length).toBeGreaterThan(10);
    expect(travelled / 600).toBeGreaterThan(60); // the network keeps flowing (no gridlock): metres per second, fleet-wide
  });

  it("is deterministic and ignores invalid steps", () => {
    const a = createTrafficSim(plan, 20, 5, 5), b = createTrafficSim(plan, 20, 5, 5);
    expect(a.vehicles).toEqual(b.vehicles);
    const snapshot = structuredClone(a.vehicles);
    stepTrafficSim(a, 3);
    stepTrafficSim(a, NaN);
    expect(a.vehicles).toEqual(snapshot);
  });
});

/** Vehicles on turn pieces of the same junction from perpendicular approaches = a cross conflict. */
function countBoxConflicts(sim: TrafficSim) {
  const byJ = new Map<number, { dir: [number, number] }[]>();
  for (const v of sim.vehicles) {
    const p = sim.pieces[v.piece]!;
    if (p.kind !== "turn") continue;
    byJ.set(p.junction, [...(byJ.get(p.junction) ?? []), { dir: p.approachDir! }]);
  }
  let n = 0;
  for (const list of byJ.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]!.dir, b = list[j]!.dir;
    if (a[0] * b[0] + a[1] * b[1] === 0) n++;
  }
  return n;
}
