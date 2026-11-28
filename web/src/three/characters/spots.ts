/**
 * Finds real interaction spots in the office layout for CEO directions (§20–21): workstation,
 * coffee machine, meeting-room chair, prayer-room mat, sofa. Seats/points already used by another
 * employee are skipped so two characters never share a seat.
 */
import type { Employee, FurnitureAsset, OfficeLayout, OfficeObject, Room } from "@/types/api";

export type SpotKind = "workstation" | "coffee" | "meeting" | "prayer" | "break";
export type Spot = { objectId: string; point: number; activity: string; label: string };

const inside = (o: OfficeObject, r: Room) => Math.abs(o.x - r.x) <= r.width / 2 && Math.abs(o.z - r.z) <= r.depth / 2;

/** "<objectId>:<point>" keys in use by employees other than `exceptId` (server positions + CEO overrides). */
export function occupiedSpots(employees: Employee[], overrides: Record<string, { kind: string; objectId?: string; point?: number }>, exceptId: string) {
  const used = new Set<string>();
  for (const e of employees) {
    if (e.id === exceptId) continue;
    const o = overrides[e.id];
    if (o?.kind === "object" && o.objectId) used.add(`${o.objectId}:${o.point ?? 0}`);
    const p = e.state?.position as { objectId?: string; point?: number } | null | undefined;
    if (!o && p?.objectId) used.add(`${p.objectId}:${p.point ?? 0}`);
  }
  return used;
}

export function findSpot(layout: OfficeLayout, assets: Map<string, FurnitureAsset>, kind: SpotKind, employee: Employee, used: Set<string>, preferFloorId?: string | null): Spot | null {
  if (kind === "workstation") return employee.workstationId ? { objectId: employee.workstationId, point: 0, activity: "desk", label: "Back at workstation" } : null;
  const floors = [...layout.floors].sort((a, b) => Number(b.id === preferFloorId) - Number(a.id === preferFloorId));
  for (const f of floors) {
    const rooms = (k: string) => f.rooms.filter((r) => r.kind === k);
    let candidates: { o: OfficeObject; points: number; activity: string; label: string }[] = [];
    if (kind === "coffee") {
      candidates = f.objects.filter((o) => /coffee/.test(o.assetId) && (assets.get(o.assetId)?.interactionPoints.length ?? 0) > 0).map((o) => ({ o, points: assets.get(o.assetId)!.interactionPoints.length, activity: "coffee", label: "Coffee break" }));
    } else if (kind === "meeting") {
      const rs = rooms("meeting");
      candidates = f.objects.filter((o) => assets.get(o.assetId)?.category === "chairs" && (assets.get(o.assetId)?.seats.length ?? 0) > 0 && rs.some((r) => inside(o, r))).map((o) => ({ o, points: assets.get(o.assetId)!.seats.length, activity: "meeting", label: "In the meeting room" }));
    } else if (kind === "prayer") {
      const rs = rooms("prayer");
      candidates = f.objects.filter((o) => (assets.get(o.assetId)?.interactionPoints.length ?? 0) > 0 && rs.some((r) => inside(o, r))).map((o) => ({ o, points: assets.get(o.assetId)!.interactionPoints.length, activity: "pray", label: "Prayer break" }));
    } else if (kind === "break") {
      candidates = f.objects.filter((o) => /sofa|armchair|lounge/.test(o.assetId) && (assets.get(o.assetId)?.seats.length ?? 0) > 0).map((o) => ({ o, points: assets.get(o.assetId)!.seats.length, activity: "rest", label: "Taking a break" }));
    }
    for (const c of candidates) for (let i = 0; i < c.points; i++) if (!used.has(`${c.o.id}:${i}`)) return { objectId: c.o.id, point: i, activity: c.activity, label: c.label };
  }
  return null;
}
