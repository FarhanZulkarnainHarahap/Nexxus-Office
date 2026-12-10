import { describe, expect, it } from "vitest";
import { createCityPlan } from "@/three/world/cityPlan";
import { arrivalPath, canArrive, canDepart, departurePath, parkingLot, pullOutPath, segPose, type Seg } from "@/three/world/parking";

const plan = createCityPlan({ hqWidth: 28, hqDepth: 18 });
const lot = parkingLot(plan)!;
const ends = (s: Seg) => [segPose(s, 0, lot), segPose(s, s.length, lot)] as const;
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function continuous(segs: Seg[]) {
  for (let i = 1; i < segs.length; i++) {
    const [, prevEnd] = ends(segs[i - 1]!), [nextStart] = ends(segs[i]!);
    expect(Math.hypot(prevEnd.x - nextStart.x, prevEnd.z - nextStart.z)).toBeLessThan(1e-6);
    expect(angle(prevEnd.yaw, nextStart.yaw)).toBeLessThan(0.15); // no snapping of the car's nose
  }
}

describe("car park manoeuvres", () => {
  it("derives the lot from the plan (aisle behind the stalls, driveway before the kerb)", () => {
    expect(lot.aisleZ).toBeGreaterThan(lot.rowZ + 2.6);
    expect(lot.aisleZ + 3).toBeLessThan(lot.kerbZ);
    expect(lot.laneZ).toBeGreaterThan(lot.kerbZ);
    expect(plan.parking.filter((s) => canArrive(lot, s.x)).length).toBeGreaterThan(5);
  });

  it("departure reverses out nose-first-facing the building, then drives to the kerb", () => {
    for (const st of plan.parking.filter((s) => canDepart(lot, s.x))) {
      const segs = departurePath(lot, st.x);
      continuous(segs);
      const [start] = ends(segs[0]!);
      expect(segs[0]!.rev).toBe(true);
      expect(start.x).toBeCloseTo(st.x);
      expect(start.z).toBeCloseTo(st.z);
      expect(angle(start.yaw, st.yaw)).toBeLessThan(0.03); // parked heading (first chord of the curve)
      expect(start.y).toBeCloseTo(lot.top);
      const [, end] = ends(segs[segs.length - 1]!);
      expect(end.x).toBeCloseTo(lot.dwX);
      expect(angle(end.yaw, 0)).toBeLessThan(0.03); // facing the street (+z)
      // the pull-out continues from there onto the lane, heading +x, at road level
      const { seg } = pullOutPath(lot);
      continuous([segs[segs.length - 1]!, seg]);
      const [, joined] = ends(seg);
      expect(joined.z).toBeCloseTo(lot.laneZ);
      expect(angle(joined.yaw, Math.PI / 2)).toBeLessThan(0.03);
      expect(joined.y).toBe(0);
    }
  });

  it("arrival goes from the lane into the stall and ends parked like the others", () => {
    for (const st of plan.parking.filter((s) => canArrive(lot, s.x))) {
      const segs = arrivalPath(lot, lot.dwX - 20, st.x);
      continuous(segs);
      expect(segs.every((s) => !s.rev && s.length > 0)).toBe(true);
      const [start] = ends(segs[0]!);
      expect(start.z).toBeCloseTo(lot.laneZ);
      const [, end] = ends(segs[segs.length - 1]!);
      expect(end.x).toBeCloseTo(st.x);
      expect(end.z).toBeCloseTo(st.z);
      expect(angle(end.yaw, st.yaw)).toBeLessThan(0.03);
      // stays inside the HQ block once off the street
      for (const s of segs.slice(1)) for (const p of s.pts) expect(p[1]).toBeLessThanOrEqual(lot.laneZ + 1e-6);
    }
  });
});
