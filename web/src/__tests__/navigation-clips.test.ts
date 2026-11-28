import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildNavGrid, cellOf, centerOf, findPath, nearestFree, validateReachability, type NavGrid, type Vec2 } from "@/three/systems/navigation";
import { CLIPS, REQUIRED_ANIMATIONS, getClip } from "@/three/characters/clips";
import { mixamoBones, type VrmTemplate } from "@/three/characters/vrm";
import type { Employee, Floor, FurnitureAsset, OfficeLayout, OfficeObject, Room } from "@/types/api";
import { findSpot, occupiedSpots } from "@/three/characters/spots";

const desk: FurnitureAsset = {
  id: "desk", name: "desk", category: "desks", width: 1.6, depth: 0.8, height: 0.75, source: "custom", license: "x", modelUrl: "/m.glb", thumbnailUrl: null,
  placementRules: {}, placement: "floor", defaultRotation: 0, defaultScale: 1, collision: { type: "box" }, interactionPoints: [], seats: [], materialOptions: [],
  triangles: 1, sourceUrl: null, author: null, attribution: null, aliasOf: null,
};
const assets = new Map([["desk", desk]]);
const room = (id: string, x0: number, x1: number, over: Partial<Room> = {}): Room => ({
  id, key: id, name: id, kind: "office", x: (x0 + x1) / 2, z: 0, width: x1 - x0, depth: 10, floorMaterial: "wood-oak", wallMaterial: "solid", doors: [], ...over,
});
const floor = (rooms: Room[], objects: OfficeObject[] = []): Floor => ({ id: "f", level: 1, name: "L1", elevation: 0, width: 20, depth: 10, rooms, objects });
const blockedAt = (g: NavGrid, [x, z]: Vec2) => {
  const [c, r] = cellOf(g, x, z);
  return g.blocked[r * g.cols + c] === 1;
};

// Two side-by-side rooms sharing the wall at x = 0; the west room is the elevator core.
const withDoor = () => floor([room("core", -10, 0, { kind: "core", doors: [{ edge: "east", at: 0, width: 1.2 }] }), room("studio", 0, 10)]);
const noDoor = () => floor([room("core", -10, 0, { kind: "core" }), room("studio", 0, 10)]);

describe("navigation", () => {
  it("routes through a door and never through blocked cells", () => {
    const g = buildNavGrid(withDoor(), assets);
    const path = findPath(g, [-5, 0], [5, 0]);
    expect(path).not.toBeNull();
    expect(path!.at(-1)![0]).toBeCloseTo(5, 0);
    // densely sample every segment: no sample may fall on a blocked cell
    for (let i = 1; i < path!.length; i++) {
      const [a, b] = [path![i - 1]!, path![i]!];
      for (let t = 0; t <= 1; t += 0.05) expect(blockedAt(g, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])).toBe(false);
    }
  });

  it("finds no path when the shared wall has no door", () => {
    const g = buildNavGrid(noDoor(), assets);
    expect(findPath(g, [-5, 0], [5, 0])).toBeNull();
  });

  it("keeps a door open when a neighbour's longer, door-less edge overlaps it (HQ restroom case)", () => {
    // lounge x −10…0 spans the full depth; restroom x 0…10 only covers z 0…5 and has its door on that shared line
    const lounge = room("core", -10, 0, { kind: "core" });
    const restroom: Room = { ...room("wc", 0, 10), z: 2.5, depth: 5, doors: [{ edge: "west", at: -1, width: 1.0 }] };
    const f = floor([lounge, restroom]);
    expect(findPath(buildNavGrid(f, assets), [-5, 0], [5, 2.5])).not.toBeNull();
    expect(validateReachability(f, assets).ok).toBe(true);
  });

  it("validateReachability reports rooms cut off from the core", () => {
    expect(validateReachability(withDoor(), assets)).toEqual({ ok: true, unreachable: [] });
    expect(validateReachability(noDoor(), assets)).toEqual({ ok: false, unreachable: ["studio"] });
  });

  it("walks around furniture", () => {
    const f = floor([room("open", -10, 10, { kind: "core" })], [{ id: "d", floorId: "f", roomId: null, assetId: "desk", x: 0, y: 0, z: 0, rotationY: Math.PI / 2, scale: 1, materials: {}, meta: {} }]);
    const g = buildNavGrid(f, assets);
    expect(blockedAt(g, [0, 0])).toBe(true);
    const path = findPath(g, [-3, 0], [3, 0]);
    expect(path).not.toBeNull();
    expect(path!.some(([, z]) => Math.abs(z) > 0.8)).toBe(true); // detoured past the 1.6 m desk
  });

  it("nearestFree returns cell indices; centerOf maps them back into the floor (drop/landing positions)", () => {
    const g = buildNavGrid(withDoor(), assets);
    const cell = nearestFree(g, -5.03, 1.07)!;
    expect(Number.isInteger(cell[0]) && Number.isInteger(cell[1])).toBe(true);
    const [x, z] = centerOf(g, cell[0], cell[1]);
    expect(Math.hypot(x + 5.03, z - 1.07)).toBeLessThan(0.2);
    expect(Math.abs(x)).toBeLessThanOrEqual(10);
    expect(Math.abs(z)).toBeLessThanOrEqual(5);
  });

  it("treats other characters' cells as dynamic obstacles", () => {
    const g = buildNavGrid(floor([room("open", -10, 10, { kind: "core" })]), assets);
    const straight = findPath(g, [-3, 0], [3, 0])!;
    expect(straight.length).toBe(2); // open floor → string-pulled to a single segment
    const wall = new Set<number>();
    for (let z = -1; z <= 1; z += 0.1) {
      const [c, r] = cellOf(g, 0, z);
      wall.add(r * g.cols + c);
    }
    const around = findPath(g, [-3, 0], [3, 0], wall)!;
    expect(around.length).toBeGreaterThan(2);
  });
});

/** Minimal template: identity rests, or a rotated parent to exercise the retargeting formula. */
function template(parentWorld = new THREE.Quaternion(), rest = new THREE.Quaternion()): VrmTemplate {
  const bone = (node: string) => ({ node, rest: rest.clone(), parentWorld: parentWorld.clone(), restPos: new THREE.Vector3(0, 0.9, 0) });
  return {
    url: "test", kind: "vrm", scene: new THREE.Group(), vrm: null, footY: 0, hipsParentInv: new THREE.Matrix3(), hipsHeight: 0.9, height: 1.6, clips: new Map(),
    bones: { hips: bone("Hips"), leftUpperArm: bone("L_UpperArm"), rightUpperArm: bone("R_UpperArm"), spine: bone("Spine"), leftUpperLeg: bone("L_UpperLeg"), rightUpperLeg: bone("R_UpperLeg"), leftLowerLeg: bone("L_LowerLeg"), rightLowerLeg: bone("R_LowerLeg") },
  };
}

describe("animation clips", () => {
  it("defines every required animation with well-formed keyframes", () => {
    for (const id of REQUIRED_ANIMATIONS) {
      const c = CLIPS[id];
      expect(c, id).toBeDefined();
      const times = c!.keys.map(([t]) => t);
      expect(times[0], id).toBe(0);
      for (let i = 1; i < times.length; i++) expect(times[i]!, id).toBeGreaterThan(times[i - 1]!);
      expect(times.at(-1)!, id).toBeLessThanOrEqual(c!.duration + 1e-9);
    }
  });

  it("builds cached THREE clips with quaternion tracks on existing bones only", () => {
    const t = template();
    const walk = getClip(t, "walk");
    expect(getClip(t, "walk")).toBe(walk);
    expect(walk.duration).toBeCloseTo(CLIPS.walk!.duration);
    const names = walk.tracks.map((k) => k.name);
    expect(names).toContain("L_UpperArm.quaternion");
    expect(names).toContain("Hips.position");
    for (const n of names) expect(["Hips", "L_UpperArm", "R_UpperArm", "Spine", "L_UpperLeg", "R_UpperLeg", "L_LowerLeg", "R_LowerLeg"]).toContain(n.split(".")[0]);
  });

  it("retargets world-aligned deltas: parentWorld · local = Δ · parentWorld · rest", () => {
    const parentWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -1.1, 0.7));
    const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0.4, 0.1));
    const t = template(parentWorld, rest);
    const clip = getClip(t, "idle");
    const track = clip.tracks.find((k) => k.name === "L_UpperArm.quaternion")!;
    const local = new THREE.Quaternion().fromArray(Array.from(track.values.slice(0, 4)));
    const deg = CLIPS.idle!.keys[0]![1].leftUpperArm!;
    const delta = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(deg.map((v) => (v * Math.PI) / 180) as [number, number, number]), "XYZ"));
    const lhs = parentWorld.clone().multiply(local);
    const rhs = delta.clone().multiply(parentWorld).multiply(rest);
    expect(Math.abs(lhs.dot(rhs))).toBeCloseTo(1, 6);
  });

  it("falls back to idle for unknown clip ids", () => {
    const t = template();
    expect(getClip(t, "no-such-clip").duration).toBeCloseTo(CLIPS.idle!.duration);
  });
});

describe("Mixamo-rigged GLB characters", () => {
  it("maps Mixamo bone names (with prefix) onto VRM humanoid bones", () => {
    const root = new THREE.Group();
    const mk = (name: string, parent: THREE.Object3D) => {
      const b = new THREE.Bone();
      b.name = name;
      parent.add(b);
      return b;
    };
    const hips = mk("mixamorig:Hips", root);
    const spine = mk("mixamorig:Spine", hips);
    mk("mixamorig:LeftArm", spine);
    mk("mixamorig:RightUpLeg", hips);
    mk("headfront", spine); // non-humanoid helper bones are ignored
    const map = mixamoBones(root);
    expect(map.hips?.name).toBe("mixamorig:Hips");
    expect(map.spine?.name).toBe("mixamorig:Spine");
    expect(map.leftUpperArm?.name).toBe("mixamorig:LeftArm");
    expect(map.rightUpperLeg?.name).toBe("mixamorig:RightUpLeg");
    expect(Object.keys(map)).toHaveLength(4);
  });

  it("converts world-space hips offsets into a cm-scaled armature's local space", () => {
    const t = template();
    // armature scaled 0.01 (centimetres): a 0.28 m drop must become 28 local units
    t.hipsParentInv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01)).invert();
    t.bones.hips!.restPos.set(0, 90, 0);
    const clip = getClip(t, "sit_idle");
    const pos = clip.tracks.find((k) => k.name === "Hips.position")!;
    const authoredY = CLIPS.sit_idle!.keys[0]![1]._hips![1];
    expect(pos.values[1]).toBeCloseTo(90 + authoredY * 100, 3);
  });
});

describe("CEO direction spots", () => {
  const chair: FurnitureAsset = { ...desk, id: "chair-office", category: "chairs", seats: [{ kind: "seat", x: 0, y: 0.45, z: 0, facing: 0 }] };
  const coffee: FurnitureAsset = { ...desk, id: "coffee-machine", category: "kitchen", interactionPoints: [{ kind: "use", x: 0, y: 0, z: 0.5, facing: Math.PI }] };
  const cat = new Map([["chair-office", chair], ["coffee-machine", coffee]]);
  const meeting = room("meet", -10, 0, { kind: "meeting" });
  const obj = (id: string, assetId: string, x: number): OfficeObject => ({ id, floorId: "f", roomId: null, assetId, x, y: 0, z: 0, rotationY: 0, scale: 1, materials: {}, meta: {} });
  const layout: OfficeLayout = { officeId: "o", version: 1, floors: [floor([meeting, room("pantry", 0, 10)], [obj("c1", "chair-office", -6), obj("c2", "chair-office", -4), obj("cm", "coffee-machine", 5)])] } as unknown as OfficeLayout;
  const emp = (id: string, position?: { objectId: string; point: number }): Employee => ({ id, workstationId: "desk-1", state: position ? { position } : null } as unknown as Employee);

  it("returns the first free meeting chair and skips seats used by others", () => {
    const a = emp("a"), b = emp("b", { objectId: "c1", point: 0 });
    const used = occupiedSpots([a, b], {}, "a");
    expect(findSpot(layout, cat, "meeting", a, used)?.objectId).toBe("c2");
  });

  it("respects CEO overrides when computing occupancy", () => {
    const a = emp("a"), b = emp("b");
    const used = occupiedSpots([a, b], { b: { kind: "object", objectId: "c1", point: 0 } }, "a");
    expect(used.has("c1:0")).toBe(true);
  });

  it("finds coffee machines and the workstation; returns null when nothing matches", () => {
    const a = emp("a");
    expect(findSpot(layout, cat, "coffee", a, new Set())).toMatchObject({ objectId: "cm", activity: "coffee" });
    expect(findSpot(layout, cat, "workstation", a, new Set())).toMatchObject({ objectId: "desk-1", activity: "desk" });
    expect(findSpot(layout, cat, "prayer", a, new Set())).toBeNull();
  });
});

describe("RTS formation slots", () => {
  it("gives every selected character its own reachable, spaced, walkable slot", async () => {
    const { formationSlots, FORMATION_SPACING } = await import("@/three/characters/commands");
    const g = buildNavGrid(floor([room("open", -10, 10, { kind: "core" })]), assets);
    const slots = formationSlots(g, [0, 0], 6);
    expect(slots).toHaveLength(6);
    for (let i = 0; i < slots.length; i++) {
      const [c, r] = cellOf(g, slots[i]![0], slots[i]![1]);
      expect(g.blocked[r * g.cols + c]).toBe(0);
      for (let j = i + 1; j < slots.length; j++) expect(Math.hypot(slots[i]![0] - slots[j]![0], slots[i]![1] - slots[j]![1])).toBeGreaterThanOrEqual(FORMATION_SPACING * 0.95 - 1e-9);
    }
  });

  it("does not place slots on the other side of a door-less wall", async () => {
    const { formationSlots } = await import("@/three/characters/commands");
    const g = buildNavGrid(noDoor(), assets);
    const slots = formationSlots(g, [-0.6, 0], 9); // right next to the shared wall at x = 0
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) expect(s[0]).toBeLessThan(0); // all on the west side
  });
});

describe("two-bone arm IK", () => {
  const rig = () => {
    const root = new THREE.Group();
    const shoulder = new THREE.Bone(); shoulder.name = "upper"; shoulder.position.set(0.2, 1.4, 0); root.add(shoulder);
    const elbow = new THREE.Bone(); elbow.name = "lower"; elbow.position.set(0.28, 0, 0); shoulder.add(elbow); // T-pose arm along +X
    const hand = new THREE.Bone(); hand.name = "hand"; hand.position.set(0.25, 0, 0); elbow.add(hand);
    root.updateMatrixWorld(true);
    return { root, shoulder, elbow, hand };
  };
  const fwd = new THREE.Vector3(0, 0, 1);

  it("places the hand exactly on a reachable target (keyboard-like, in front and below)", async () => {
    const { findArm, solveArm } = await import("@/three/characters/ik");
    const { root, hand } = rig();
    const arm = findArm(root, { upper: "upper", lower: "lower", hand: "hand" }, 1)!;
    const target = new THREE.Vector3(0.15, 1.05, 0.3);
    solveArm(arm, target, 1, fwd);
    expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(target)).toBeLessThan(0.01);
  });

  it("never stretches the arm for an unreachable target and keeps bone lengths", async () => {
    const { findArm, solveArm } = await import("@/three/characters/ik");
    const { root, shoulder, elbow, hand } = rig();
    const arm = findArm(root, { upper: "upper", lower: "lower", hand: "hand" }, 1)!;
    solveArm(arm, new THREE.Vector3(0.2, 1.4, 3), 1, fwd);
    const a = shoulder.getWorldPosition(new THREE.Vector3()), b = elbow.getWorldPosition(new THREE.Vector3()), c = hand.getWorldPosition(new THREE.Vector3());
    expect(a.distanceTo(b)).toBeCloseTo(0.28, 4);
    expect(b.distanceTo(c)).toBeCloseTo(0.25, 4);
    expect(a.distanceTo(c)).toBeLessThanOrEqual(0.53 * 0.99 + 1e-6);
  });

  it("weight 0 leaves the animated pose untouched", async () => {
    const { findArm, solveArm } = await import("@/three/characters/ik");
    const { root, hand } = rig();
    const before = hand.getWorldPosition(new THREE.Vector3());
    solveArm(findArm(root, { upper: "upper", lower: "lower", hand: "hand" }, 1)!, new THREE.Vector3(0, 0, 0), 0, fwd);
    expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeLessThan(1e-9);
  });
});
