/**
 * RTS-style character commands (master prompt v3 §19–26): move with formation slots, waypoint
 * append, stop and hold. Visual only — real AI execution is never paused or cancelled here.
 */
import { centerOf, findPath, nearestFree, type NavGrid, type Vec2 } from "../systems/navigation";
import { useCharacters } from "@/stores/characters";

/** Minimum spacing between formation slots (m). */
export const FORMATION_SPACING = 0.7;

/**
 * Distinct walkable destination slots around `dest` for `n` characters (loose "gather" formation):
 * the nearest free cells to the destination, at least FORMATION_SPACING apart and reachable from it.
 * Returns fewer than `n` slots only if the area is too crowded.
 */
export function formationSlots(grid: NavGrid, dest: Vec2, n: number): Vec2[] {
  const centreCell = nearestFree(grid, dest[0], dest[1]);
  if (!centreCell) return [];
  const centre = centerOf(grid, centreCell[0], centreCell[1]);
  const slots: Vec2[] = [centre];
  for (let ring = 1; slots.length < n && ring <= 12; ring++) {
    const r = ring * FORMATION_SPACING;
    const count = Math.max(6, Math.round((2 * Math.PI * r) / FORMATION_SPACING));
    for (let i = 0; i < count && slots.length < n; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.37;
      const want: Vec2 = [centre[0] + Math.cos(a) * r, centre[1] + Math.sin(a) * r];
      const cell = nearestFree(grid, want[0], want[1]);
      if (!cell) continue;
      const p = centerOf(grid, cell[0], cell[1]);
      if (Math.hypot(p[0] - want[0], p[1] - want[1]) > FORMATION_SPACING * 0.6) continue; // snapped too far (wall/furniture)
      if (slots.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < FORMATION_SPACING * 0.95)) continue;
      if (!findPath(grid, centre, p)) continue; // e.g. other side of a wall
      slots.push(p);
    }
  }
  return slots;
}

/** Issue a move to `dest` for each employee; nearest characters take the nearest slots. */
export function issueMove(ids: string[], floorId: string, grid: NavGrid, dest: Vec2, from: (id: string) => Vec2 | undefined, append: boolean) {
  const { command, queues, overrides } = useCharacters.getState();
  const slots = formationSlots(grid, dest, ids.length);
  if (!slots.length) return false;
  const order = [...ids].sort((a, b) => dist(from(a), dest) - dist(from(b), dest));
  order.forEach((id, i) => {
    const slot = slots[i % slots.length]!;
    // facing: along the leg that arrives at this slot (from the previous waypoint when appending)
    const prev = append ? lastPoint(queues[id], overrides[id]) ?? from(id) : from(id);
    const facing = prev ? Math.atan2(slot[0] - prev[0], slot[1] - prev[1]) : 0;
    command(id, { kind: "spot", floorId, pos: slot, facing, label: ids.length > 1 ? "Moving with the group" : "Directed by CEO" }, append);
  });
  return true;
}

/** S: stop where they stand (queue cleared). */
export function stopAt(ids: string[], floorId: string, from: (id: string) => Vec2 | undefined) {
  const { command } = useCharacters.getState();
  for (const id of ids) {
    const p = from(id);
    if (p) command(id, { kind: "spot", floorId, pos: p, facing: 0, label: "Stopped" });
  }
}

const dist = (p: Vec2 | undefined, q: Vec2) => (p ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 1e9);
function lastPoint(queue: { kind: string; pos?: Vec2 }[] | undefined, current: { kind: string; pos?: Vec2 } | undefined): Vec2 | undefined {
  const last = queue?.length ? queue[queue.length - 1] : current;
  return last && last.kind === "spot" ? last.pos : undefined;
}
