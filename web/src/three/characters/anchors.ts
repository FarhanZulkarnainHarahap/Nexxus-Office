/**
 * Furniture interaction anchors (furniture-local → floor-local). Anchors are derived from the real
 * furniture transform (position, rotation, scale) and asset dimensions, so they stay correct when an
 * object is moved, rotated or duplicated in Build Mode. All results are floor-local metres; heights are
 * above the floor.
 *
 *   workstation: seat (hip) point + facing, keyboard L/R hand targets, mouse target, monitor look target
 *   counter appliance (coffee machine): standing anchor within arm reach of the counter edge, a button /
 *   dispenser hand target, and a cup-set-down point — the standing anchor slides along the counter to
 *   avoid stools and other blocked cells.
 */
import type { FurnitureAsset, OfficeObject } from "@/types/api";
import { cellOf, type NavGrid, type Vec2 } from "../systems/navigation";

export type V3 = [number, number, number];
export type WorkAnchors = { kind: "work"; seat: Vec2; facing: number; leftHand: V3; rightHand: V3; mouse: V3; look: V3 };
export type CounterAnchors = { kind: "counter"; stand: Vec2; facing: number; button: V3; cupRest: V3; look: V3 };
export type Anchors = WorkAnchors | CounterAnchors;

/** Distance from the desk's front edge to the seated hip point (m). Knees go under the desk. */
export const SEAT_GAP = 0.2;
/** Standing distance from a counter's front edge (m): within natural forearm reach. */
export const COUNTER_REACH = 0.3;

/** furniture-local (x, z) → floor-local (x, z) using the object's rotation and scale. */
export function toFloor(o: OfficeObject, lx: number, lz: number): Vec2 {
  const c = Math.cos(o.rotationY), s = Math.sin(o.rotationY), k = o.scale ?? 1;
  return [o.x + (lx * c + lz * s) * k, o.z + (-lx * s + lz * c) * k];
}

/**
 * Workstation anchors for a desk: the chair side is the desk's local +Z (its "work" interaction point).
 * The keyboard sits 0.22 m in from the front edge, the mouse 0.32 m to the right of it.
 */
export function deskAnchors(desk: OfficeObject, asset: FurnitureAsset, computer?: { o: OfficeObject; a: FurnitureAsset } | null): WorkAnchors {
  const scale = desk.scale ?? 1;
  const d = asset.depth / 2, h = desk.y + asset.height * scale;
  // keyboard: just behind the front edge of the computer set actually standing on this desk (else a desk default)
  let kbZ = d - 0.2, kbX = 0;
  if (computer) {
    const c = Math.cos(-desk.rotationY), s = Math.sin(-desk.rotationY);
    const dx = computer.o.x - desk.x, dz = computer.o.z - desk.z;
    const lx = (dx * c + dz * s) / scale, lz = (-dx * s + dz * c) / scale; // computer position in desk-local space
    kbX = lx;
    kbZ = Math.min(d - 0.08, lz + (computer.a.depth * (computer.o.scale ?? 1) / 2 - 0.1) / scale);
  }
  const seat = toFloor(desk, kbX, d + SEAT_GAP);
  const k = (x: number, z = kbZ): V3 => {
    const p = toFloor(desk, kbX + x, z);
    return [p[0], h + 0.025, p[1]];
  };
  const look = toFloor(desk, kbX, kbZ - 0.35);
  // seated facing the desk (local -Z): the character's right hand is on local +X
  return { kind: "work", seat, facing: desk.rotationY + Math.PI, leftHand: k(-0.12), rightHand: k(0.1), mouse: k(0.36, kbZ + 0.03), look: [look[0], h + 0.32, look[1]] };
}

/**
 * Anchors for an appliance standing on a counter (coffee machine). The standing anchor is placed
 * COUNTER_REACH in front of the supporting counter's front edge, then slid sideways along the counter
 * (up to ±0.7 m) to the nearest walkable nav cell, so stools never block it.
 */
export function counterApplianceAnchors(machine: OfficeObject, machineAsset: FurnitureAsset, counter: OfficeObject | null, counterAsset: FurnitureAsset | null, grid: NavGrid | null): CounterAnchors {
  // front direction of the machine (its use point is on local +Z)
  const dir: Vec2 = [Math.sin(machine.rotationY), Math.cos(machine.rotationY)];
  // front edge: the counter's edge if it supports the machine, else the machine's own front face
  let edgeDist = machineAsset.depth * (machine.scale ?? 1) / 2;
  if (counter && counterAsset) {
    const dx = machine.x - counter.x, dz = machine.z - counter.z;
    const along = dx * dir[0] + dz * dir[1]; // machine offset from the counter centre along "front"
    const relative = machine.rotationY - counter.rotationY;
    const extent = (Math.abs(Math.sin(relative)) * counterAsset.width + Math.abs(Math.cos(relative)) * counterAsset.depth) * (counter.scale ?? 1) / 2;
    edgeDist = Math.max(edgeDist, extent - along);
  }
  const base: Vec2 = [machine.x + dir[0] * (edgeDist + COUNTER_REACH), machine.z + dir[1] * (edgeDist + COUNTER_REACH)];
  const side: Vec2 = [dir[1], -dir[0]];
  let stand = base;
  if (grid) {
    const free = (p: Vec2) => {
      const [c, r] = cellOf(grid, p[0], p[1]);
      return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && !grid.blocked[r * grid.cols + c];
    };
    if (!free(base)) {
      for (let i = 1; i <= 7; i++) {
        const off = i * 0.1;
        const a: Vec2 = [base[0] + side[0] * off, base[1] + side[1] * off], b: Vec2 = [base[0] - side[0] * off, base[1] - side[1] * off];
        if (free(a)) { stand = a; break; }
        if (free(b)) { stand = b; break; }
      }
    }
  }
  const btn = toFloor(machine, 0.08, machineAsset.depth / 2);
  const rest = toFloor(machine, 0, machineAsset.depth / 2 - 0.08);
  // face the machine from wherever the standing anchor ended up
  const facing = Math.atan2(machine.x - stand[0], machine.z - stand[1]);
  return { kind: "counter", stand, facing, button: [btn[0], Math.max(machine.y + 0.05, machine.y + machineAsset.height * (machine.scale ?? 1) * 0.7), btn[1]], cupRest: [rest[0], machine.y + 0.05, rest[1]], look: [machine.x, machine.y + machineAsset.height * (machine.scale ?? 1) * 0.8, machine.z] };
}
