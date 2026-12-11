import { describe, expect, it } from "vitest";
import type { Floor } from "@/types/api";
import { deriveWalls } from "@/three/systems/walls";
import { atriumSpec } from "@/three/world/hqGeometry";

const room = (key: string, kind: string, x: number, z: number, width: number, depth: number, doors: unknown[]) =>
  ({ id: key, key, name: key, kind, x, z, width, depth, floorMaterial: "wood-oak", wallMaterial: "glass", doors }) as Floor["rooms"][number];

// Nexxus HQ L1 front row: reception on the −z facade with its entrance door 2.85 m east of centre
const floor = {
  id: "f1", level: 1, name: "L1", elevation: 0, width: 28, depth: 18, objects: [],
  rooms: [
    room("reception", "reception", -1, -5.75, 10, 6.5, [{ edge: "south", at: 0, width: 2.4 }, { edge: "north", at: 2.85, width: 1.8 }]),
    room("data-entry", "data-entry", -10, -5.75, 8, 6.5, [{ edge: "south", at: 2.2, width: 1.1 }]),
  ],
} as unknown as Floor;

describe("building entrance", () => {
  it("cuts the reception's facade door into the exterior wall, nowhere else", () => {
    const { exterior } = deriveWalls(floor);
    const withDoor = exterior.filter((w) => w.doors.length);
    expect(withDoor).toHaveLength(1);
    const w = withDoor[0]!;
    expect(w.from[1]).toBeLessThan(-9); // the −z (north) facade
    const mid = (w.from[0] + w.to[0]) / 2;
    expect(mid + w.doors[0]!.at).toBeCloseTo(-1 + 2.85, 5);
    expect(w.doors[0]!.width).toBe(1.8);
  });

  it("keeps the interior south door of the reception on the corridor wall", () => {
    const { interior } = deriveWalls(floor);
    const south = interior.find((w) => Math.abs(w.from[1] - -2.5) < 1e-6 && w.doors.some((d) => Math.abs((w.from[0] + w.to[0]) / 2 + d.at - -1) < 1e-6));
    expect(south).toBeTruthy();
  });

  it("lines the lobby's revolving door up with that doorway and keeps it inside the lobby", () => {
    expect(atriumSpec(18, [3.6, 3.6], 2.85).door.x).toBeCloseTo(2.85, 5);
    expect(atriumSpec(18, [3.6, 3.6]).door.x).toBe(0);
    const far = atriumSpec(18, [3.6, 3.6], 9).door;
    expect(far.x + far.r).toBeLessThan(5); // clear of the corner post at w/2
  });
});
