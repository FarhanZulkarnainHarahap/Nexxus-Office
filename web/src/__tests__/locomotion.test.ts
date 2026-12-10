import { describe, expect, it } from "vitest";
import { accelerate, deskStretch, desiredWalkSpeed, FIDGETS, giveWay, inTheWay, nextFidget, strideRate } from "@/three/characters/behaviour";
import { CLIPS } from "@/three/characters/clips";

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
