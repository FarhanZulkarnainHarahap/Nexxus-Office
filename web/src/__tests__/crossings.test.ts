import { describe, expect, it } from "vitest";
import { createCityPlan, ROAD_W } from "@/three/world/cityPlan";
import { SIGNAL, createTrafficSim, signalState, stepTrafficSim, type TrafficSim } from "@/three/world/cityTraffic";
import { armKey, buildCrossings, mayCross, nearestOnRoute, onRoad, passedOnLoop, redRemaining } from "@/three/world/crossings";

const plan = createCityPlan({ hqWidth: 28, hqDepth: 18 });

describe("zebra crossings", () => {
  const { crossings, entries } = buildCrossings(plan);

  it("connects neighbouring sidewalk loops at zebras, from both kerbs", () => {
    expect(crossings.length).toBeGreaterThan(4);
    for (const c of crossings) {
      for (const end of c.ends) {
        const n = Math.min(...plan.walkLoops.map((r) => nearestOnRoute(r, end).dist));
        expect(n).toBeLessThan(1.2);
      }
      // zebra centre sits between the junction box and the stop line
      const j = plan.junctions[c.junction]!;
      const from = Math.hypot(c.centre[0] - j.x, c.centre[1] - j.z);
      expect(from).toBeGreaterThan(ROAD_W / 2);
      expect(from).toBeLessThan(ROAD_W / 2 + 3);
      expect(onRoad(c, c.centre[0], c.centre[1])).toBe(true);
      expect(onRoad(c, c.ends[0][0], c.ends[0][1])).toBe(false);
    }
    expect(entries.flat().length).toBe(crossings.length * 2);
    entries.forEach((list, loop) => list.forEach((e) => {
      expect(e.toLoop).not.toBe(loop); // always leads to the neighbouring block
      expect(e.d).toBeGreaterThanOrEqual(0);
      expect(e.d).toBeLessThanOrEqual(plan.walkLoops[loop]!.length);
    }));
  });

  it("detects passing an entry point, including across the loop seam", () => {
    expect(passedOnLoop(10, 12, 11)).toBe(true);
    expect(passedOnLoop(10, 12, 13)).toBe(false);
    expect(passedOnLoop(99, 1, 0.5)).toBe(true);
    expect(passedOnLoop(99, 1, 99.5)).toBe(true);
    expect(passedOnLoop(99, 1, 50)).toBe(false);
  });

  it("counts down the red phase and is zero on green/yellow", () => {
    const j = { offset: 0 };
    expect(redRemaining(j, "x", 1)).toBe(0); // x green
    const cycle = 2 * (SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed);
    const redStart = SIGNAL.green + SIGNAL.yellow;
    expect(signalState(j, "x", redStart + 1)).toBe("red");
    expect(redRemaining(j, "x", redStart + 1)).toBeCloseTo(cycle - redStart - 1);
    expect(redRemaining(j, "z", 1)).toBeGreaterThan(0);
  });

  it("only lets pedestrians cross on red with time to spare, and vehicles yield to an occupied zebra", () => {
    const sim = createTrafficSim(plan, 30, 11, 20);
    const c = crossings[0]!;
    const j = sim.junctions[c.junction]!;
    let allowedOnGreen = 0, allowedOnRed = 0;
    for (let i = 0; i < 1600; i++) {
      stepTrafficSim(sim, 0.05);
      if (mayCross(sim, c, 10)) {
        if (signalState(j, c.axis, sim.t) !== "red") allowedOnGreen++;
        else allowedOnRed++;
        expect(redRemaining(j, c.axis, sim.t)).toBeGreaterThanOrEqual(11);
      }
    }
    expect(allowedOnGreen).toBe(0);
    expect(allowedOnRed).toBeGreaterThan(0);
  });

  it("no vehicle enters a turn into an arm while its zebra is occupied", () => {
    const sim: TrafficSim = createTrafficSim(plan, 34, 5, 20);
    for (const c of crossings) sim.crosswalks.set(c.key, 1);
    const inBox = new Set(sim.vehicles.filter((v) => v.box >= 0).map((v) => v.id));
    for (let i = 0; i < 1200; i++) {
      stepTrafficSim(sim, 0.05);
      for (const v of sim.vehicles) {
        if (v.box < 0 || inBox.has(v.id)) continue;
        const key = armKey(v.box, sim.pieces[v.turn]!.dir);
        expect(sim.crosswalks.get(key) ?? 0).toBe(0);
      }
    }
  });
});
