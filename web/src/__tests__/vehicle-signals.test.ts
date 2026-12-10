import { describe, expect, it } from "vitest";
import { createCityPlan } from "@/three/world/cityPlan";
import { createBrakeTracker, createTrafficSim, stepTrafficSim, turnSignal, type CityVehicle, type TrafficSim } from "@/three/world/cityTraffic";

const plan = createCityPlan({ hqWidth: 28, hqDepth: 18 });

/** Right of heading (fx, fz) in y-up space is (−fz, fx). */
const rightOf = (f: [number, number]): [number, number] => [-f[1], f[0]];

describe("vehicle turn signals", () => {
  const sim = createTrafficSim(plan, 30, 7, 0);
  const turns = sim.pieces.filter((p) => p.kind === "turn");

  it("signals the side the vehicle turns towards, nothing when going straight", () => {
    let right = 0, left = 0;
    for (const t of turns) {
      const v = { piece: t.id, s: 1, plan: [] } as unknown as CityVehicle;
      const sig = turnSignal(sim, v);
      if (t.movement === "straight") { expect(sig).toBe(0); continue; }
      const r = rightOf(t.approachDir!);
      const towardsRight = r[0] * t.dir[0] + r[1] * t.dir[1] > 0;
      expect(sig).toBe(towardsRight ? 1 : -1);
      if (sig === 1) right++; else left++;
    }
    expect(right).toBeGreaterThan(0);
    expect(left).toBeGreaterThan(0);
  });

  it("starts signalling only within the warning distance before the junction", () => {
    const t = turns.find((p) => p.movement !== "straight")!;
    const lane = sim.pieces[t.from!]!;
    const far = { piece: lane.id, s: Math.max(0, lane.length - 60), plan: [t.id] } as unknown as CityVehicle;
    const near = { piece: lane.id, s: lane.length - 10, plan: [t.id] } as unknown as CityVehicle;
    if (lane.length > 60) expect(turnSignal(sim, far)).toBe(0);
    expect(turnSignal(sim, near)).not.toBe(0);
  });
});

describe("brake lights", () => {
  it("light up when stopping and while standing, and go off when cruising", () => {
    const sim = { t: 0, vehicles: [{ id: 1, speed: 10 }] } as unknown as TrafficSim;
    const b = createBrakeTracker();
    const v = sim.vehicles[0]!;
    b.update(sim, 0.1);
    expect(b.braking(sim, v)).toBe(false);
    sim.t = 0.1; v.speed = 9.5; b.update(sim, 0.1); // −5 m/s²
    expect(b.braking(sim, v)).toBe(true);
    sim.t = 0.2; v.speed = 9.5; b.update(sim, 0.1); // held for 0.5 s
    expect(b.braking(sim, v)).toBe(true);
    sim.t = 0.8; v.speed = 9.6; b.update(sim, 0.6);
    expect(b.braking(sim, v)).toBe(false);
    sim.t = 1; v.speed = 0; b.update(sim, 0.2); // standing at a light
    expect(b.braking(sim, v)).toBe(true);
  });

  it("track a live simulation without errors and see both states", () => {
    const sim = createTrafficSim(plan, 30, 3, 30);
    const b = createBrakeTracker();
    let on = 0, off = 0;
    for (let i = 0; i < 400; i++) {
      const t0 = sim.t;
      stepTrafficSim(sim, 0.05);
      b.update(sim, sim.t - t0);
      for (const v of sim.vehicles) if (b.braking(sim, v)) on++; else off++;
    }
    expect(on).toBeGreaterThan(0);
    expect(off).toBeGreaterThan(on * 0.2);
  });
});
