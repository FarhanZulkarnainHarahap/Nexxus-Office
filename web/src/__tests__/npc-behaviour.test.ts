import { describe, expect, it, vi } from "vitest";
import { chatClip, entrancePoint, entryPoint, exitPoint, glanceTarget, socialPairs, speaking, workWeights } from "@/three/characters/behaviour";
import { isStreaming, markProgress, OUTCOME_MS, useAgentSignals } from "@/stores/agent-signals";

const floor = { width: 28, depth: 18, rooms: [{ kind: "reception", x: -1 }] } as unknown as Parameters<typeof entrancePoint>[0];

describe("NPC routines: floor transitions", () => {
  it("leaves through the L1 entrance when going home, the elevator otherwise", () => {
    const ent = entrancePoint(floor)!;
    expect(ent).toEqual([-1, -8.4]);
    const lift: [number, number] = [5, 2];
    expect(exitPoint(true, true, ent, lift)).toEqual(ent);
    expect(exitPoint(false, true, ent, lift)).toEqual(lift); // to another floor
    expect(exitPoint(true, false, null, lift)).toEqual(lift); // home from an upper floor
    expect(exitPoint(true, false, null, null)).toBeNull(); // nowhere to walk → removed directly
    expect(entryPoint(true, true, ent, lift)).toEqual(ent);
  });

  it("clamps the entrance away from the building corners", () => {
    expect(entrancePoint({ ...floor, rooms: [{ kind: "reception", x: 13 }] } as typeof floor)![0]).toBe(8);
    expect(entrancePoint({ ...floor, rooms: [] } as unknown as typeof floor)).toBeNull();
  });
});

describe("NPC routines: work micro-activities follow real agent signals", () => {
  it("types while output streams and looks at the monitor while processing", () => {
    const streaming = workWeights({ real: true, clip: "typing", streaming: true, failed: false });
    const processing = workWeights({ real: true, clip: "typing", streaming: false, failed: false });
    expect(streaming.typing).toBeGreaterThan(streaming.monitor_read + streaming.thinking);
    expect(processing.monitor_read + processing.thinking).toBeGreaterThan(processing.typing);
  });
  it("idle (simulated) desk time keeps the default mix; a failed task adds thinking", () => {
    expect(workWeights({ real: false, clip: "typing", streaming: false, failed: false })).toEqual({ typing: 5, mouse: 2, monitor_read: 2, thinking: 1 });
    expect(workWeights({ real: false, clip: "typing", streaming: false, failed: true }).thinking).toBe(5);
  });
});

describe("NPC routines: shared-break conversations", () => {
  it("pairs nearest same-kind neighbours, at most one partner each", () => {
    const pairs = socialPairs([
      { id: "a", pos: [0, 0], kind: "coffee" },
      { id: "b", pos: [1, 0], kind: "coffee" },
      { id: "c", pos: [1.5, 0], kind: "coffee" },
      { id: "d", pos: [1.2, 0.2], kind: "rest" },
      { id: "e", pos: [20, 0], kind: "rest" },
    ]);
    expect(pairs.get("b")?.with).toEqual([1.5, 0]); // b–c is the closest pair
    expect(pairs.get("c")?.with).toEqual([1, 0]);
    expect(pairs.has("a")).toBe(false);
    expect(pairs.has("d")).toBe(false); // different break kind, and e is too far
    expect(pairs.get("b")!.first).not.toBe(pairs.get("c")!.first);
  });
  it("takes turns: exactly one of the two speaks at any time", () => {
    for (let t = 0; t < 60; t += 0.7) expect(speaking(t, true, 3)).not.toBe(speaking(t, false, 3));
    const turns = new Set(Array.from({ length: 60 }, (_, i) => speaking(i, true, 3)));
    expect(turns.size).toBe(2);
  });
  it("uses seated clips on sofas and standing clips at the coffee point", () => {
    expect([chatClip(true, true), chatClip(true, false), chatClip(false, true), chatClip(false, false)]).toEqual(["meeting", "resting", "talking", "listening"]);
  });
});

describe("agent signals", () => {
  it("streaming expires after the window; outcomes clear themselves", () => {
    markProgress("emp", 1000);
    expect(isStreaming("emp", 2000)).toBe(true);
    expect(isStreaming("emp", 20_000)).toBe(false);
    vi.useFakeTimers();
    useAgentSignals.getState().report("emp", "done");
    expect(useAgentSignals.getState().outcomes.emp?.kind).toBe("done");
    vi.advanceTimersByTime(OUTCOME_MS.done + 1);
    expect(useAgentSignals.getState().outcomes.emp).toBeUndefined();
    vi.useRealTimers();
  });
});

describe("coffee station anchors", () => {
  it("takes the cup from the worktop of a floor-standing cart, and from the counter for a counter machine", async () => {
    const { counterApplianceAnchors } = await import("@/three/characters/anchors");
    const cart = { id: "c", assetId: "coffee-cart", x: 0, y: 0, z: 0, rotationY: 0, scale: 1 } as never;
    const cartAsset = { id: "coffee-cart", width: 1.54, depth: 0.64, height: 1.45 } as never;
    expect(counterApplianceAnchors(cart, cartAsset, null, null, null).cupRest[1]).toBeCloseTo(0.9, 1);
    const machine = { id: "m", assetId: "coffee-machine", x: 0, y: 0.92, z: 0, rotationY: 0, scale: 1 } as never;
    const machineAsset = { id: "coffee-machine", width: 0.42, depth: 0.42, height: 0.7 } as never;
    expect(counterApplianceAnchors(machine, machineAsset, null, null, null).cupRest[1]).toBeCloseTo(0.97);
  });
});

describe("social glance", () => {
  const at = (entries: [string, number, number][]) => new Map(entries.map(([id, x, y]) => [id, { x, y }]));
  it("picks the nearest colleague in front, ignoring self, people behind and far away", () => {
    // facing +z (yaw 0)
    const m = at([["me", 0, 0], ["behind", 0, -1], ["far", 0, 5], ["side", 2, 0.2], ["front", 0.3, 1.8], ["closer", -0.4, 1.2]]);
    expect(glanceTarget("me", { x: 0, y: 0 }, 0, m)).toEqual({ x: -0.4, y: 1.2 });
  });
  it("returns nothing when nobody is in view", () => {
    expect(glanceTarget("me", { x: 0, y: 0 }, Math.PI, at([["a", 0, 1.5], ["b", 0.1, 0.2]]))).toBeNull();
  });
});
