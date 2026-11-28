import { describe, expect, it } from "vitest";
import { footprint, snapToWall, surfaceHeightAt, validatePlacement } from "@/three/systems/placement";
import { deriveWalls, spans } from "@/three/systems/walls";
import { useBuildHistory } from "@/stores/build-history";
import type { Floor, FurnitureAsset, OfficeObject, Room } from "@/types/api";

const asset = (id: string, over: Partial<FurnitureAsset> = {}): FurnitureAsset => ({
  id, name: id, category: "desks", width: 1.6, depth: 0.8, height: 0.75, source: "custom", license: "x", modelUrl: `/models/${id}.glb`, thumbnailUrl: null,
  placementRules: {}, placement: "floor", defaultRotation: 0, defaultScale: 1, collision: { type: "box" }, interactionPoints: [], seats: [], materialOptions: [],
  triangles: 100, sourceUrl: null, author: null, attribution: null, aliasOf: null, ...over,
});
const obj = (id: string, assetId: string, x: number, z: number, rotationY = 0): OfficeObject => ({ id, floorId: "f", roomId: null, assetId, x, y: 0, z, rotationY, scale: 1, materials: {}, meta: {} });
const room = (key: string, x0: number, x1: number, z0: number, z1: number, over: Partial<Room> = {}): Room => ({
  id: key, key, name: key, kind: "office", x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, floorMaterial: "wood-oak", wallMaterial: "glass", doors: [], ...over,
});
const floor = (rooms: Room[], objects: OfficeObject[] = []): Floor => ({ id: "f", level: 1, name: "L1", elevation: 0, width: 20, depth: 10, rooms, objects });

const assets = new Map<string, FurnitureAsset>([
  ["desk", asset("desk")],
  ["chair", asset("chair", { category: "chairs", width: 0.6, depth: 0.6, height: 1.1 })],
  ["rug", asset("rug", { category: "decorations", width: 3, depth: 2, height: 0.01, collision: { type: "none" } })],
  ["monitor", asset("monitor", { category: "computers", placement: "surface", width: 0.8, depth: 0.4, height: 0.5 })],
  ["art", asset("art", { category: "decorations", placement: "wall", width: 1.2, depth: 0.04, height: 0.85 })],
]);

describe("placement", () => {
  it("swaps footprint axes on quarter turns", () => {
    const f = footprint(0, 0, Math.PI / 2, 2, 1);
    expect(f.maxX - f.minX).toBeCloseTo(1);
    expect(f.maxZ - f.minZ).toBeCloseTo(2);
  });
  it("rejects overlapping floor furniture and out-of-bounds placement", () => {
    const fl = floor([], [obj("a", "desk", 0, 0)]);
    expect(validatePlacement({ x: 0.5, z: 0, rotationY: 0, asset: assets.get("desk")! }, fl, fl.objects, assets).ok).toBe(false);
    expect(validatePlacement({ x: 3, z: 0, rotationY: 0, asset: assets.get("desk")! }, fl, fl.objects, assets).ok).toBe(true);
    expect(validatePlacement({ x: 9.6, z: 0, rotationY: 0, asset: assets.get("desk")! }, fl, fl.objects, assets).reason).toMatch(/Outside/);
  });
  it("lets chairs tuck under desks and ignores rugs and surface items", () => {
    const fl = floor([], [obj("a", "desk", 0, 0), obj("r", "rug", 3, 0)]);
    expect(validatePlacement({ x: 0, z: 0.3, rotationY: 0, asset: assets.get("chair")! }, fl, fl.objects, assets).ok).toBe(true);
    expect(validatePlacement({ x: 3, z: 0, rotationY: 0, asset: assets.get("desk")! }, fl, fl.objects, assets).ok).toBe(true);
    expect(validatePlacement({ x: 0, z: 0, rotationY: 0, asset: assets.get("monitor")! }, fl, fl.objects, assets).ok).toBe(true);
  });
  it("finds the supporting surface height for surface items", () => {
    expect(surfaceHeightAt(0.2, 0.1, [obj("a", "desk", 0, 0)], assets)).toBeCloseTo(0.75);
    expect(surfaceHeightAt(5, 5, [obj("a", "desk", 0, 0)], assets)).toBe(0);
  });
  it("snaps wall items to the nearest wall facing into the room", () => {
    const fl = floor([room("r", -10, 0, -5, 0)]);
    const north = snapToWall(-5, -4.8, assets.get("art")!, fl);
    expect(north.rotationY).toBe(0);
    expect(north.z).toBeGreaterThan(-5);
    const west = snapToWall(-9.9, -2.5, assets.get("art")!, fl);
    expect(west.rotationY).toBeCloseTo(Math.PI / 2);
  });
});

describe("walls", () => {
  it("cuts door openings out of a wall", () => {
    expect(spans(6, [{ at: 0, width: 2 }])).toEqual([[-3, -1], [1, 3]]);
    expect(spans(6, [])).toEqual([[-3, 3]]);
  });
  it("draws a shared interior edge once and merges doors from both rooms", () => {
    const a = room("a", -10, 0, -5, 0, { doors: [{ edge: "east", at: 1, width: 1 }] });
    const b = room("b", 0, 10, -5, 0, { doors: [{ edge: "west", at: -1, width: 1 }] });
    const { interior } = deriveWalls(floor([a, b]));
    const shared = interior.filter((w) => w.from[0] === 0 && w.to[0] === 0);
    expect(shared).toHaveLength(1);
    expect(shared[0]!.doors).toHaveLength(2);
  });
  it("splits exterior walls into solid spans for service rooms and windows elsewhere", () => {
    const rec = room("rec", -4, 4, -5, 0, { kind: "reception" });
    const { exterior } = deriveWalls(floor([rec]));
    const north = exterior.filter((w) => w.normal[1] === -1);
    expect(north.some((w) => w.solid)).toBe(true);
    expect(north.some((w) => !w.solid)).toBe(true);
  });
});

describe("build history (undo/redo)", () => {
  it("undoes and redoes in order and clears redo on new actions", async () => {
    const log: string[] = [];
    const h = useBuildHistory.getState();
    h.clear();
    const op = (n: string) => ({ label: n, undo: async () => void log.push(`undo ${n}`), redo: async () => void log.push(`redo ${n}`) });
    h.push(op("a"));
    h.push(op("b"));
    await useBuildHistory.getState().undo();
    await useBuildHistory.getState().undo();
    await useBuildHistory.getState().redo();
    expect(log).toEqual(["undo b", "undo a", "redo a"]);
    useBuildHistory.getState().push(op("c"));
    expect(useBuildHistory.getState().future).toHaveLength(0);
  });
  it("keeps the operation on the stack and reports an error if the API call fails", async () => {
    const h = useBuildHistory.getState();
    h.clear();
    h.push({ label: "x", undo: async () => { throw new Error("409"); }, redo: async () => {} });
    await useBuildHistory.getState().undo();
    expect(useBuildHistory.getState().past).toHaveLength(1);
    expect(useBuildHistory.getState().error).toMatch(/409/);
  });
});
