/**
 * HQ car-park manoeuvres (pure path maths, unit-tested; City.tsx drives the state machine).
 *
 * Layout (cityPlan hqGrounds): one row of stalls facing the building (cars nose −z), an aisle behind
 * them, and a driveway from the aisle's +x end down to the street on the +z side, whose near lane
 * runs +x.
 *   depart — reverse out in an arc (nose ends up +x), drive along the aisle, turn down the driveway,
 *            stop at the kerb; then (when the lane is clear) pull out onto the +x lane and hand over
 *            to the traffic simulation.
 *   arrive — taken over from traffic on the +x lane: turn into the driveway, up to the aisle, along
 *            it (−x) and nose into the stall.
 */
import { CURB_H, LANE_OFFSET, ROAD_W, SIDEWALK, type CityPlan } from "./cityPlan";
import type { Point } from "./simulation";

export type Seg = { rev: boolean; pts: Point[]; length: number };
export type ParkingLot = { dwX: number; aisleZ: number; kerbZ: number; laneZ: number; rowZ: number; top: number };

/** Car-park surface height above the asphalt (same as the HQ grounds). */
export const LOT_TOP = CURB_H + 0.15;

export function parkingLot(plan: CityPlan): ParkingLot | null {
  const first = plan.parking[0];
  if (!first) return null;
  const c = plan.centre;
  const rowZ = first.z;
  const aisleZ = (rowZ + 2.6 + (c.z1 - SIDEWALK)) / 2;
  return { dwX: c.x1 - SIDEWALK - 6, aisleZ, kerbZ: c.z1, laneZ: c.z1 + ROAD_W / 2 - LANE_OFFSET, rowZ, top: LOT_TOP };
}

/** Stalls that can depart / be arrived at with the fixed manoeuvres (far enough from the driveway). */
export const canDepart = (lot: ParkingLot, sx: number) => sx < lot.dwX - 1;
export const canArrive = (lot: ParkingLot, sx: number) => sx < lot.dwX - 8;

function seg(rev: boolean, pts: Point[]): Seg {
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return { rev, pts, length };
}
const line = (rev: boolean, a: Point, b: Point) => seg(rev, [a, b]);
function curve(rev: boolean, a: Point, c: Point, b: Point, n = 20) {
  const pts: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return seg(rev, pts);
}

/** Stall → kerb (waits there for a gap). */
export function departurePath(lot: ParkingLot, sx: number): Seg[] {
  const { dwX, aisleZ, rowZ, kerbZ } = lot;
  const backTo: Point = [sx - 4.5, aisleZ];
  return [
    curve(true, [sx, rowZ], [sx, aisleZ], backTo),
    line(false, backTo, [dwX - 3, aisleZ]),
    curve(false, [dwX - 3, aisleZ], [dwX, aisleZ], [dwX, aisleZ + 3]),
    line(false, [dwX, aisleZ + 3], [dwX, kerbZ - 0.6]),
  ];
}

/** Kerb → onto the +x lane; the car joins traffic at the returned hand-off x. */
export function pullOutPath(lot: ParkingLot): { seg: Seg; handoffX: number } {
  const handoffX = lot.dwX + 5;
  return { seg: curve(false, [lot.dwX, lot.kerbZ - 0.6], [lot.dwX, lot.laneZ], [handoffX, lot.laneZ]), handoffX };
}

/** From a point on the +x lane (before the driveway) into stall `sx`. */
export function arrivalPath(lot: ParkingLot, fromX: number, sx: number): Seg[] {
  const { dwX, aisleZ, rowZ, kerbZ, laneZ } = lot;
  const out: Seg[] = [];
  if (fromX < dwX - 5) out.push(line(false, [fromX, laneZ], [dwX - 5, laneZ]));
  out.push(
    curve(false, [dwX - 5, laneZ], [dwX, laneZ], [dwX, kerbZ - 0.6]),
    line(false, [dwX, kerbZ - 0.6], [dwX, aisleZ + 3]),
    curve(false, [dwX, aisleZ + 3], [dwX, aisleZ], [dwX - 3, aisleZ]),
    line(false, [dwX - 3, aisleZ], [sx + 4.5, aisleZ]),
    curve(false, [sx + 4.5, aisleZ], [sx, aisleZ], [sx, rowZ]),
  );
  return out;
}

/** Pose `d` metres along a segment; yaw is the car's nose (reversed when backing up), y follows the kerb ramp. */
export function segPose(s: Seg, d: number, lot: ParkingLot) {
  let rest = Math.max(0, Math.min(s.length, d));
  let i = 1;
  for (; i < s.pts.length - 1; i++) {
    const l = Math.hypot(s.pts[i]![0] - s.pts[i - 1]![0], s.pts[i]![1] - s.pts[i - 1]![1]);
    if (rest <= l) break;
    rest -= l;
  }
  const a = s.pts[i - 1]!, b = s.pts[i]!;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = l > 0 ? Math.min(1, rest / l) : 1;
  const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
  const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + (s.rev ? Math.PI : 0);
  // ramp from the lot surface down to the road over the last 1.5 m before the kerb
  const y = lot.top * Math.max(0, Math.min(1, (lot.kerbZ - z) / 1.5));
  return { x, z, y, yaw };
}
