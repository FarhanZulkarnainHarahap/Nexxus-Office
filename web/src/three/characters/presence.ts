/**
 * Live floor-local positions of the characters on the active floor (x, y = world z), written by
 * each Character every frame and read by environment props (automatic doors). Plain module
 * state on purpose: per-frame writes must not trigger React renders.
 */
export const livePositions = new Map<string, { x: number; y: number }>();
/** Characters currently walking (ground speed > 0.1 m/s); anyone absent is standing or seated. */
export const liveWalking = new Set<string>();

/** True if any character stands within the box `along`/`across` of a point on a wall (dir = unit wall direction). */
export function someoneNear(cx: number, cz: number, dirX: number, dirZ: number, along: number, across: number) {
  for (const p of livePositions.values()) {
    const dx = p.x - cx, dz = p.y - cz;
    if (Math.abs(dx * dirX + dz * dirZ) < along && Math.abs(-dx * dirZ + dz * dirX) < across) return true;
  }
  return false;
}
