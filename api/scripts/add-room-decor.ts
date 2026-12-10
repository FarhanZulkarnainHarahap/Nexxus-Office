/**
 * Phase 2 per-room interior pass: gives furnished rooms of "Nexxus HQ" that still lack them a plant,
 * a light source and a piece of wall decor — without touching anything already placed.
 *
 * ADDITIVE + IDEMPOTENT + VERSIONED:
 *   • every new object carries meta.key "decor-<floor>-<room>-<role>"; keys that already exist are skipped,
 *     and a role is only filled while the room still has nothing of that category (so rooms the owner
 *     decorated by hand are left alone),
 *   • rooms with no furniture at all (work in progress in Build Mode) are skipped,
 *   • placements are computed from the live layout: inside the room, clear of every floor-standing
 *     object (+ clearance), clear of door approaches; wall decor only on solid walls (never on glass or
 *     window walls), clear of door openings, other wall items and tall furniture standing against the wall,
 *   • recorded as one new layout version (roll back from Company → Layout history).
 *
 *   npx tsx scripts/add-room-decor.ts            # apply
 *   npx tsx scripts/add-room-decor.ts --dry-run  # print the plan only
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const PI = Math.PI;
const DRY = process.argv.includes("--dry-run");

type Edge = "north" | "south" | "east" | "west";
type Door = { edge: Edge; at: number; width: number };
type Asset = { id: string; category: string; placement: string; width: number; depth: number; height: number; collision: unknown; placementRules: unknown };
type Obj = { assetId: string; roomId: string | null; x: number; y: number; z: number; rotationY: number; scale: number; meta: unknown };
type RoomRow = { id: string; key: string; name: string; kind: string; x: number; z: number; width: number; depth: number; wallMaterial: string; doors: unknown };
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Rooms whose exterior edges render as solid plaster (mirrors web/src/three/systems/walls.ts). */
const SOLID_KINDS = new Set(["reception", "core", "restroom", "prayer", "server"]);
/** What each role is allowed in. Server rooms stay bare (no plants/lamps next to racks). */
const NO_PLANT = new Set(["server"]);
const NO_LAMP = new Set(["server", "core", "restroom"]);
const NO_WALL = new Set(["server"]);
const ART = ["art-abstract-1", "frame-picture-2", "art-abstract-2", "frame-picture-1"];

const has = (objs: Obj[], re: RegExp) => objs.some((o) => re.test(o.assetId));
const PLANT_RE = /plant|planter/;
const LAMP_RE = /lamp|light/;
const WALL_RE = /art|frame|clock|whiteboard|shelves|bookshelf|display|sign|tv/;

function footprint(x: number, z: number, rot: number, w: number, d: number, scale = 1, pad = 0): Box {
  const quarter = Math.abs(Math.round(rot / (PI / 2))) % 2 === 1;
  const hw = ((quarter ? d : w) * scale) / 2 + pad, hd = ((quarter ? w : d) * scale) / 2 + pad;
  return { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
}
const overlap = (a: Box, b: Box) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const bounds = (r: RoomRow) => ({ x0: r.x - r.width / 2, x1: r.x + r.width / 2, z0: r.z - r.depth / 2, z1: r.z + r.depth / 2 });
const doorsOf = (r: RoomRow) => (Array.isArray(r.doors) ? (r.doors as Door[]) : []);

/** Keep-out boxes in front of (and behind) every door on the floor: 1.4 m deep, door width + 0.6 m wide. */
function doorZones(rooms: RoomRow[]): Box[] {
  const out: Box[] = [];
  for (const r of rooms) {
    const b = bounds(r);
    for (const d of doorsOf(r)) {
      const half = d.width / 2 + 0.3, deep = 1.4;
      if (d.edge === "north" || d.edge === "south") {
        const cx = r.x + d.at, z = d.edge === "north" ? b.z0 : b.z1;
        out.push({ minX: cx - half, maxX: cx + half, minZ: z - deep, maxZ: z + deep });
      } else {
        const cz = r.z + d.at, x = d.edge === "west" ? b.x0 : b.x1;
        out.push({ minX: x - deep, maxX: x + deep, minZ: cz - half, maxZ: cz + half });
      }
    }
  }
  return out;
}

/** Door openings on a wall line, in absolute along-line coordinates (any room's door on that line counts). */
function openingsOnLine(rooms: RoomRow[], horiz: boolean, coord: number): [number, number][] {
  const out: [number, number][] = [];
  for (const r of rooms) {
    const b = bounds(r);
    for (const d of doorsOf(r)) {
      const lineCoord = d.edge === "north" ? b.z0 : d.edge === "south" ? b.z1 : d.edge === "west" ? b.x0 : b.x1;
      const dHoriz = d.edge === "north" || d.edge === "south";
      if (dHoriz !== horiz || Math.abs(lineCoord - coord) > 0.05) continue;
      const c = (dHoriz ? r.x : r.z) + d.at;
      out.push([c - d.width / 2, c + d.width / 2]);
    }
  }
  return out;
}

/** Is the wall at `along` on this room edge solid plaster (not glass, not a window wall)? */
function solidAt(floor: { width: number; depth: number }, rooms: RoomRow[], room: RoomRow, edge: Edge, along: number) {
  const b = bounds(room), W = floor.width / 2, D = floor.depth / 2, eps = 0.05;
  const horiz = edge === "north" || edge === "south";
  const coord = edge === "north" ? b.z0 : edge === "south" ? b.z1 : edge === "west" ? b.x0 : b.x1;
  const exterior = horiz ? Math.abs(Math.abs(coord) - D) < eps : Math.abs(Math.abs(coord) - W) < eps;
  if (exterior) return room.kind !== "terrace" && (room.wallMaterial === "solid" || SOLID_KINDS.has(room.kind));
  // interior line: solid if any room with an edge on this line covering `along` is solid
  return rooms.some((r) => {
    if (r.wallMaterial !== "solid") return false;
    const rb = bounds(r);
    const edges = horiz ? [rb.z0, rb.z1] : [rb.x0, rb.x1];
    if (!edges.some((c) => Math.abs(c - coord) < eps)) return false;
    const [lo, hi] = horiz ? [rb.x0, rb.x1] : [rb.z0, rb.z1];
    return along >= lo - 1e-6 && along <= hi + 1e-6;
  });
}

type Placement = { assetId: string; x: number; y: number; z: number; rotationY: number; why: string };

function planRoom(floor: { level: number; width: number; depth: number }, rooms: RoomRow[], room: RoomRow, objs: Obj[], assets: Map<string, Asset>, artIdx: { i: number }) {
  const mine = objs.filter((o) => o.roomId === room.id);
  if (!mine.length) return { skipped: "no furniture yet", out: [] as Placement[] };
  const b = bounds(room);
  const zones = doorZones(rooms);
  const out: Placement[] = [];
  const blocking = () =>
    [...objs, ...out.map((p) => ({ ...p, roomId: room.id, scale: 1, meta: {} }))].flatMap((o) => {
      const a = assets.get(o.assetId);
      if (!a || a.placement !== "floor" || (a.collision as { type?: string })?.type === "none" || /rug/.test(a.id)) return [];
      return [footprint(o.x, o.z, o.rotationY, a.width, a.depth, o.scale, a.category === "chairs" ? 0.25 : 0.15)];
    });

  /** Floor item: try the room's corners, then points along each wall; pick the most open spot. */
  const floorSpot = (assetId: string) => {
    const a = assets.get(assetId);
    if (!a) return null;
    const m = Math.max(a.width, a.depth) / 2 + 0.12; // clear of the wall (partition half-thickness + gap)
    const cands: [number, number][] = [];
    const xs = [b.x0 + m, b.x1 - m], zs = [b.z0 + m, b.z1 - m];
    for (const x of xs) for (const z of zs) cands.push([x, z]);
    for (let t = 0.25; t < 1; t += 0.125) {
      const x = b.x0 + m + (b.x1 - b.x0 - 2 * m) * t, z = b.z0 + m + (b.z1 - b.z0 - 2 * m) * t;
      cands.push([x, zs[0]!], [x, zs[1]!], [xs[0]!, z], [xs[1]!, z]);
    }
    const block = blocking();
    let best: { x: number; z: number; score: number } | null = null;
    cands.forEach(([x, z], i) => {
      if (x - m < b.x0 - 1e-6 || x + m > b.x1 + 1e-6 || z - m < b.z0 - 1e-6 || z + m > b.z1 + 1e-6) return;
      const box = footprint(x, z, 0, a.width, a.depth);
      if (block.some((o) => overlap(box, o)) || zones.some((zn) => overlap(box, zn))) return;
      // openness: distance to the nearest blocking box (capped), corners preferred
      const gap = Math.min(2, ...block.map((o) => Math.hypot(Math.max(o.minX - x, 0, x - o.maxX), Math.max(o.minZ - z, 0, z - o.maxZ))));
      const score = gap + (i < 4 ? 0.6 : 0);
      if (!best || score > best.score) best = { x, z, score };
    });
    return best as { x: number; z: number } | null;
  };

  /** Wall item: solid wall, clear of openings, other wall items and tall furniture against the wall. */
  const wallSpot = (assetId: string) => {
    const a = assets.get(assetId);
    if (!a) return null;
    const mount = (a.placementRules as { mountHeight?: number })?.mountHeight ?? 1.2;
    const off = 0.06 + a.depth / 2 + 0.005;
    const walls: { edge: Edge; horiz: boolean; coord: number; lo: number; hi: number; rot: number; inward: number }[] = [
      { edge: "north", horiz: true, coord: b.z0, lo: b.x0, hi: b.x1, rot: 0, inward: 1 },
      { edge: "south", horiz: true, coord: b.z1, lo: b.x0, hi: b.x1, rot: PI, inward: -1 },
      { edge: "west", horiz: false, coord: b.x0, lo: b.z0, hi: b.z1, rot: PI / 2, inward: 1 },
      { edge: "east", horiz: false, coord: b.x1, lo: b.z0, hi: b.z1, rot: -PI / 2, inward: -1 },
    ];
    const half = a.width / 2;
    let best: { x: number; z: number; rot: number; y: number; score: number } | null = null;
    for (const w of walls) {
      const openings = openingsOnLine(rooms, w.horiz, w.coord);
      const mid = (w.lo + w.hi) / 2;
      for (let s = w.lo + half + 0.3; s <= w.hi - half - 0.3 + 1e-6; s += 0.25) {
        if (![s - half, s, s + half].every((p) => solidAt(floor, rooms, room, w.edge, p))) continue;
        if (openings.some(([o0, o1]) => s + half > o0 - 0.35 && s - half < o1 + 0.35)) continue;
        const depthIn = w.coord + w.inward * off;
        const x = w.horiz ? s : depthIn, z = w.horiz ? depthIn : s;
        // strip in front of the wall that must not hold other wall items or tall pieces
        const strip = w.horiz
          ? { minX: s - half - 0.15, maxX: s + half + 0.15, minZ: Math.min(w.coord, w.coord + w.inward * 0.7), maxZ: Math.max(w.coord, w.coord + w.inward * 0.7) }
          : { minX: Math.min(w.coord, w.coord + w.inward * 0.7), maxX: Math.max(w.coord, w.coord + w.inward * 0.7), minZ: s - half - 0.15, maxZ: s + half + 0.15 };
        const clash = [...objs, ...out.map((p) => ({ ...p, roomId: room.id, scale: 1, meta: {} }))].some((o) => {
          const oa = assets.get(o.assetId);
          if (!oa) return false;
          const tallOrWall = oa.placement === "wall" || oa.height * o.scale + o.y > mount - 0.05;
          return tallOrWall && overlap(strip, footprint(o.x, o.z, o.rotationY, oa.width, oa.depth, o.scale));
        });
        if (clash) continue;
        const score = -Math.abs(s - mid) + (w.edge === "north" ? 0.3 : 0); // centred on a wall, north walls face the iso camera
        if (!best || score > best.score) best = { x, z, rot: w.rot, y: mount, score };
      }
    }
    return best as { x: number; z: number; rot: number; y: number } | null;
  };

  const area = room.width * room.depth;
  if (!NO_PLANT.has(room.kind) && !has(mine, PLANT_RE)) {
    const id = area > 30 ? "plant-floor-large" : "plant-floor-medium";
    const p = floorSpot(id);
    if (p) out.push({ assetId: id, x: p.x, y: 0, z: p.z, rotationY: 0, why: "plant" });
  }
  if (!NO_LAMP.has(room.kind) && !has(mine, LAMP_RE)) {
    const p = floorSpot("lamp-floor");
    if (p) out.push({ assetId: "lamp-floor", x: p.x, y: 0, z: p.z, rotationY: 0, why: "lamp" });
  }
  if (!NO_WALL.has(room.kind) && !has(mine, WALL_RE)) {
    const ids = room.kind === "core" || room.kind === "prayer" ? ["clock-wall"] : [ART[artIdx.i % ART.length]!, ...ART];
    for (const id of ids) {
      const p = wallSpot(id);
      if (!p) continue;
      out.push({ assetId: id, x: p.x, y: p.y, z: p.z, rotationY: p.rot, why: "wall" });
      if (id !== "clock-wall") artIdx.i++;
      break;
    }
  }
  return { skipped: null, out };
}

async function main() {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } });
  const office = await prisma.office.findFirst({ where: { companyId: user.companyId, name: "Nexxus HQ" } });
  if (!office) throw new Error("Nexxus HQ not found");
  const assets = new Map((await prisma.furnitureAsset.findMany()).map((a) => [a.id, a as unknown as Asset]));
  for (const id of ["plant-floor-large", "plant-floor-medium", "lamp-floor", "clock-wall", ...ART]) if (!assets.has(id)) throw new Error(`Asset ${id} missing from the catalog — run the asset sync first`);
  const floors = await prisma.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true }, orderBy: { level: "asc" } });
  const existingKeys = new Set(floors.flatMap((f) => f.objects.map((o) => (o.meta as { key?: string } | null)?.key).filter(Boolean)));

  const creates: Prisma.OfficeObjectCreateManyInput[] = [];
  const artIdx = { i: 0 };
  for (const f of floors) {
    const rooms = f.rooms as unknown as RoomRow[];
    const objs = f.objects as unknown as Obj[];
    for (const r of rooms) {
      const { skipped, out } = planRoom(f, rooms, r, objs, assets, artIdx);
      if (skipped) { console.log(`L${f.level} ${r.name.padEnd(26)} skipped (${skipped})`); continue; }
      for (const p of out) {
        const key = `decor-l${f.level}-${r.key}-${p.why}`;
        if (existingKeys.has(key)) continue;
        objs.push({ assetId: p.assetId, roomId: r.id, x: p.x, y: p.y, z: p.z, rotationY: p.rotationY, scale: 1, meta: { key } });
        creates.push({ floorId: f.id, roomId: r.id, assetId: p.assetId, x: +p.x.toFixed(3), y: p.y, z: +p.z.toFixed(3), rotationY: p.rotationY, meta: { key } as Prisma.InputJsonValue });
        console.log(`L${f.level} ${r.name.padEnd(26)} + ${p.assetId.padEnd(18)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) y ${p.y} rot ${(p.rotationY / PI).toFixed(2)}π`);
      }
    }
  }
  if (!creates.length) return void console.log("Nothing to add (rooms already decorated, or excluded by kind).");
  if (DRY) return void console.log(`\n--dry-run: ${creates.length} objects planned, nothing written.`);
  await prisma.$transaction(async (tx) => {
    await tx.officeObject.createMany({ data: creates });
    const snap = await tx.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true } });
    const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId: office.id }, orderBy: { version: "desc" }, select: { version: true } });
    await tx.officeLayoutVersion.create({ data: { officeId: office.id, version: (latest?.version ?? 0) + 1, note: "Phase 2: per-room decor pass (plants, lighting, wall decor)", snapshot: JSON.parse(JSON.stringify(snap)) } });
  });
  console.log(`\nAdded ${creates.length} objects to Nexxus HQ (new layout version; roll back from Company → Layout history).`);
}
main().finally(() => prisma.$disconnect());
