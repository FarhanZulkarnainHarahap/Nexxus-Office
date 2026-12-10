import { describe, it, expect } from "vitest";
import { clutterSpots, openSpot, rugRect } from "@/three/scenes/RoomDressing";
import type { FurnitureAsset, OfficeObject, Room } from "@/types/api";

const room: Room = { id: "r", key: "lounge", name: "Lounge", kind: "lounge", x: 0, z: 0, width: 10, depth: 8, floorMaterial: "wood-oak", wallMaterial: "glass" };
const obj = (id: string, assetId: string, x: number, z: number, y = 0, rotationY = 0) => ({ id, floorId: "f", assetId, x, y, z, rotationY, scale: 1, materials: {} }) as unknown as OfficeObject;
const assets = new Map<string, FurnitureAsset>([["desk-standard", { id: "desk-standard", width: 1.6, depth: 0.8, height: 0.75 } as FurnitureAsset]]);

describe("room dressing", () => {
  it("fits the rug around the furniture cluster and keeps it inside the room", () => {
    const r = rugRect(room, [obj("a", "sofa", -1, 0), obj("b", "table", 1, 1)])!;
    expect(r.x).toBeCloseTo(0); expect(r.z).toBeCloseTo(0.5);
    expect(r.w).toBeCloseTo(3.2); expect(r.d).toBeCloseTo(2.2);
    const wide = rugRect(room, [obj("a", "sofa", -4.4, -3.4), obj("b", "sofa", 4.4, 3.4)])!;
    expect(wide.x - wide.w / 2).toBeGreaterThanOrEqual(-room.width / 2 + 0.45 - 1e-9);
    expect(wide.z + wide.d / 2).toBeLessThanOrEqual(room.depth / 2 - 0.45 + 1e-9);
    expect(rugRect({ ...room, width: 1.2 }, [])).toBeNull();
  });

  it("puts clutter on desk tops, rotated with the desk, and skips occupied spots", () => {
    const desk = obj("d", "desk-standard", 2, 3, 0, Math.PI / 2);
    const spots = clutterSpots([desk], assets);
    expect(spots.length).toBeGreaterThanOrEqual(2);
    for (const s of spots) {
      expect(s.y).toBeCloseTo(0.75);
      expect(Math.hypot(s.x - 2, s.z - 3)).toBeLessThan(0.9);
    }
    // Rotated 90°: the desk's long axis now runs along z, so the mug sits off-centre in z.
    const mug = spots.find((s) => s.kind === "mug")!;
    expect(Math.abs(mug.z - 3)).toBeGreaterThan(0.5);
    const blocked = clutterSpots([desk, obj("pc", "monitor", mug.x, mug.z, 0.75)], assets);
    expect(blocked.find((s) => s.kind === "mug")).toBeUndefined();
    expect(clutterSpots([obj("c", "chair", 0, 0)], assets)).toEqual([]);
  });

  it("finds the most open spot in a room for floor inlays", () => {
    const spot = openSpot(room, [obj("a", "sofa", -3, -2), obj("b", "desk", -3, 2)], 1);
    expect(spot.x).toBeGreaterThan(2);
    expect(Math.abs(spot.x)).toBeLessThanOrEqual(room.width / 2 - 1.3 + 1e-9);
    expect(openSpot(room, [], 1)).toMatchObject({ x: -3.7, z: -2.7 });
  });
});
