import { describe, expect, it } from "vitest";
import { accelerate, bypassPoints, cellsAround, deskStretch, detourOk, desiredWalkSpeed, FIDGETS, giveWay, inTheWay, nextFidget, strideRate } from "@/three/characters/behaviour";
import { CLIPS } from "@/three/characters/clips";
import { ELEVATOR_DOOR, leafLayout } from "@/three/scenes/ElevatorDoors";

describe("character locomotion", () => {
  it("walks at full speed on straights, slows into corners and over the last metre", () => {
    expect(desiredWalkSpeed(1.25, 5, 1)).toBeCloseTo(1.25);
    expect(desiredWalkSpeed(1.25, 5, 0)).toBeLessThan(0.6);
    expect(desiredWalkSpeed(1.25, 0.4, 1)).toBeLessThan(0.5);
    expect(desiredWalkSpeed(1.25, 0, 1)).toBeGreaterThan(0); // never stalls short of the target
  });
  it("accelerates and brakes at a bounded rate, and the stride follows the ground speed", () => {
    let v = 0;
    for (let i = 0; i < 10; i++) v = accelerate(v, 1.25, 0.05);
    expect(v).toBeCloseTo(1.25); // 0.5 s from standstill to walking pace
    expect(accelerate(1.25, 0, 0.1)).toBeCloseTo(0.85);
    expect(strideRate(1.25, 1.25)).toBe(1);
    expect(strideRate(0.3, 1.25)).toBe(0.45);
  });
});

describe("giving way", () => {
  const pos = { x: 0, y: 0 };
  it("only sees people ahead on the walking line", () => {
    const m = new Map([["b", { x: 0.1, y: 0.8 }], ["c", { x: 0.9, y: 0.6 }], ["d", { x: 0, y: -0.8 }]]);
    expect(inTheWay("a", pos, 0, m)?.id).toBe("b"); // c is beside the line, d is behind
    expect(inTheWay("a", pos, Math.PI, m)?.id).toBe("d");
  });
  it("head-on: both step to their own left, only the higher id slows down", () => {
    const a = giveWay("a", { id: "b", d: 0.6, lateral: 0 });
    const b = giveWay("b", { id: "a", d: 0.6, lateral: 0 });
    expect(a.side).toBe(1);
    expect(b.side).toBe(1);
    expect(b.speed).toBeLessThan(a.speed);
    expect(giveWay("a", { id: "b", d: 0.6, lateral: 0.3 }).side).toBe(-1); // other on my left → step right
  });
  it("always yields to someone standing still and stops short of them", () => {
    expect(giveWay("a", { id: "b", d: 0.45, lateral: 0 }, false).speed).toBe(0);
    expect(giveWay("a", { id: "b", d: 0.45, lateral: 0 }, true).speed).toBeGreaterThan(0.5); // a walking "b" yields instead
  });
});

describe("idle and desk variety", () => {
  it("fidgets are real one-shot clips and the pause varies between 8 and 16 s", () => {
    for (const f of FIDGETS) expect(CLIPS[f]?.loop).toBe(false);
    const picks = Array.from({ length: 40 }, (_, i) => nextFidget(123, i));
    expect(new Set(picks.map((p) => p.clip)).size).toBe(FIDGETS.length);
    for (const p of picks) {
      expect(p.wait).toBeGreaterThanOrEqual(8);
      expect(p.wait).toBeLessThan(16);
    }
  });
  it("never stretches while real task output is streaming", () => {
    expect(deskStretch(true, 0)).toBe(false);
    expect(deskStretch(false, 0.05)).toBe(true);
    expect(deskStretch(false, 0.5)).toBe(false);
    expect(CLIPS.sit_stretch && CLIPS.turn_step?.loop).toBe(true);
  });
});

describe("re-planning around a blocker", () => {
  const g = { cols: 20, rows: 20, x0: 0, z0: 0 };
  it("marks the cells around someone standing in the way", () => {
    const cells = cellsAround(g, 2.1, 2.1, 0.4);
    expect(cells).toContain(10 * 20 + 10); // the cell under them
    expect(cells.length).toBeGreaterThan(8);
    expect(cells.length).toBeLessThan(40);
    expect(cellsAround(g, 0.05, 0.05, 0.4).every((c) => c >= 0)).toBe(true); // clipped at the grid edge
  });
  it("squeezes past on the side already stepped to, then rejoins ahead", () => {
    // walking +z (yaw 0), blocker at origin, I stepped to my right (−x)
    const [[beside, past]] = bypassPoints({ x: 0, y: 0 }, 0, { x: -0.3, y: -0.5 });
    expect(beside![0]).toBeCloseTo(-0.55);
    expect(beside![1]).toBeCloseTo(0);
    expect(past![1]).toBeCloseTo(0.7);
  });
  it("takes reasonable detours only", () => {
    expect(detourOk(9, 5)).toBe(true);
    expect(detourOk(30, 5)).toBe(false);
  });
});

describe("elevator landing doors", () => {
  it("leaves close the full opening and retract into the jambs when open", () => {
    const l0 = leafLayout(0, -1), r0 = leafLayout(0, 1);
    expect(l0.x + l0.width / 2).toBeCloseTo(0); // meeting edges touch in the middle
    expect(r0.x - r0.width / 2).toBeCloseTo(0);
    const l1 = leafLayout(1, -1);
    expect(l1.width).toBeLessThan(0.05);
    expect(l1.x - l1.width / 2).toBeCloseTo(-ELEVATOR_DOOR.halfWidth); // outer edge stays at the jamb
  });
});
