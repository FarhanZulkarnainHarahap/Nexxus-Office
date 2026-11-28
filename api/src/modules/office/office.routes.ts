import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest } from "../../utils/errors.js";
import { publishEvent } from "../../sockets/events.js";
import { footprint, insideFloor, loadLayout, ownedOffice, snapshot } from "./office.service.js";

export const officesRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(64) });

officesRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  const [rows, company] = await Promise.all([
    prisma.office.findMany({
      where: { companyId: cid },
      orderBy: { createdAt: "asc" },
      include: { floors: { select: { id: true, level: true, name: true }, orderBy: { level: "asc" } } },
    }),
    prisma.company.findUnique({ where: { id: cid }, select: { defaultOfficeId: true } }),
  ]);
  // The company's default office is listed first (the dashboard opens it).
  const items = rows.map((o) => ({ ...o, isDefault: o.id === company?.defaultOfficeId })).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  res.json({ items });
});

const officeBody = z.object({ name: z.string().trim().min(1).max(80), location: z.string().max(120).default("") });
officesRouter.post("/", validate({ body: officeBody }), async (req, res) => {
  const { cid } = authOf(req);
  const office = await prisma.office.create({
    data: { ...req.body, companyId: cid, floors: { create: { level: 1, name: "L1", width: 24, depth: 16 } } },
    include: { floors: true },
  });
  res.status(201).json(office);
});

officesRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  res.json(await ownedOffice(authOf(req).cid, String(req.params.id)));
});

officesRouter.patch("/:id", validate({ params: idParam, body: officeBody.partial() }), async (req, res) => {
  const { cid } = authOf(req);
  await ownedOffice(cid, String(req.params.id));
  res.json(await prisma.office.update({ where: { id: String(req.params.id) }, data: req.body }));
});

officesRouter.get("/:id/layout", validate({ params: idParam }), async (req, res) => {
  const office = await ownedOffice(authOf(req).cid, String(req.params.id));
  res.json(await loadLayout(office.id));
});

const objectSchema = z.object({
  id: z.string().max(64).optional(),
  floorId: z.string(),
  roomId: z.string().nullable().optional(),
  assetId: z.string().max(80),
  x: z.number().finite(),
  y: z.number().finite().default(0),
  z: z.number().finite(),
  rotationY: z.number().finite().default(0),
  scale: z.number().min(0.1).max(10).default(1),
  materials: z.record(z.string(), z.string().max(80)).default({}),
});
const layoutBody = z.object({
  baseVersion: z.number().int().min(0),
  note: z.string().max(200).default("Layout update"),
  objects: z.array(objectSchema).max(5000),
});

/** Replaces all objects of the office. Optimistic concurrency via baseVersion. */
officesRouter.put("/:id/layout", validate({ params: idParam, body: layoutBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const b = req.body as z.infer<typeof layoutBody>;

  const floors = await prisma.floor.findMany({ where: { officeId: office.id }, include: { rooms: { select: { id: true } } } });
  const floorById = new Map(floors.map((f) => [f.id, f]));
  const assets = await prisma.furnitureAsset.findMany({ where: { id: { in: [...new Set(b.objects.map((o) => o.assetId))] } } });
  const assetById = new Map(assets.map((a) => [a.id, a]));

  const problems: string[] = [];
  b.objects.forEach((o, i) => {
    const floor = floorById.get(o.floorId);
    const asset = assetById.get(o.assetId);
    if (!floor) return void problems.push(`objects[${i}]: floor does not belong to this office`);
    if (!asset) return void problems.push(`objects[${i}]: unknown asset ${o.assetId}`);
    if (o.roomId && !floor.rooms.some((r) => r.id === o.roomId)) problems.push(`objects[${i}]: room not on this floor`);
    if (!insideFloor(footprint({ ...o, width: asset.width, depth: asset.depth }), floor)) problems.push(`objects[${i}]: outside floor bounds`);
  });
  if (problems.length) throw badRequest("Layout validation failed", problems.slice(0, 50));

  const version = await prisma.$transaction(async (tx) => {
    const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId: office.id }, orderBy: { version: "desc" }, select: { version: true } });
    if ((latest?.version ?? 0) !== b.baseVersion) throw badRequest("Layout changed since you loaded it; reload and retry");
    await tx.officeObject.deleteMany({ where: { floorId: { in: floors.map((f) => f.id) } } });
    await tx.officeObject.createMany({
      data: b.objects.map((o) => ({ ...o, id: o.id, materials: o.materials as Prisma.InputJsonValue })),
    });
    return snapshot(tx, office.id, b.note, sub);
  });

  await prisma.auditLog.create({ data: { userId: sub, action: "office.layout.update", target: office.id, data: { version } } });
  const layout = await loadLayout(office.id);
  await publishEvent(cid, "office:layout-updated", { officeId: office.id, version });
  res.json(layout);
});

officesRouter.get("/:id/floors", validate({ params: idParam }), async (req, res) => {
  const office = await ownedOffice(authOf(req).cid, String(req.params.id));
  res.json({ items: await prisma.floor.findMany({ where: { officeId: office.id }, orderBy: { level: "asc" } }) });
});

const floorBody = z.object({ name: z.string().trim().max(40).optional(), width: z.number().min(4).max(200).default(24), depth: z.number().min(4).max(200).default(16) });
officesRouter.post("/:id/floors", validate({ params: idParam, body: floorBody }), async (req, res) => {
  const { cid } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const b = req.body as z.infer<typeof floorBody>;
  const top = await prisma.floor.findFirst({ where: { officeId: office.id }, orderBy: { level: "desc" } });
  const level = (top?.level ?? 0) + 1;
  const floor = await prisma.floor.create({
    data: { officeId: office.id, level, name: b.name ?? `L${level}`, elevation: (level - 1) * 3.6, width: b.width, depth: b.depth },
  });
  await publishEvent(cid, "office:layout-updated", { officeId: office.id });
  res.status(201).json(floor);
});

officesRouter.get("/:id/rooms", validate({ params: idParam }), async (req, res) => {
  const office = await ownedOffice(authOf(req).cid, String(req.params.id));
  res.json({ items: await prisma.room.findMany({ where: { floor: { officeId: office.id } } }) });
});

officesRouter.get("/:id/layout-versions", validate({ params: idParam }), async (req, res) => {
  const office = await ownedOffice(authOf(req).cid, String(req.params.id));
  const items = await prisma.officeLayoutVersion.findMany({
    where: { officeId: office.id },
    orderBy: { version: "desc" },
    take: 50,
    select: { id: true, version: true, note: true, createdAt: true, createdById: true },
  });
  res.json({ items });
});

// ── Rooms (Build Mode: create / resize / doors / materials) ──

const doorSchema = z.object({ edge: z.enum(["north", "south", "east", "west"]), at: z.number().finite(), width: z.number().min(0.8).max(3) });
const roomBody = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.string().trim().min(1).max(40).default("office"),
  x: z.number().finite(), z: z.number().finite(), width: z.number().min(2).max(60), depth: z.number().min(2).max(60),
  floorMaterial: z.enum(["wood-oak", "wood-walnut", "parquet", "marble-white", "tile-terrazzo", "carpet-sage", "carpet", "tile-raised", "concrete", "deck"]).default("wood-oak"),
  wallMaterial: z.enum(["glass", "solid"]).default("glass"),
  doors: z.array(doorSchema).max(6).default([]),
  baseVersion: z.number().int().min(0).optional(),
});

function roomProblems(r: { x: number; z: number; width: number; depth: number; doors: { edge: string; at: number; width: number }[] }, floor: { width: number; depth: number }, others: { name: string; x: number; z: number; width: number; depth: number }[]) {
  const p: string[] = [];
  const e = 0.01;
  if (r.x - r.width / 2 < -floor.width / 2 - e || r.x + r.width / 2 > floor.width / 2 + e || r.z - r.depth / 2 < -floor.depth / 2 - e || r.z + r.depth / 2 > floor.depth / 2 + e) p.push("Room extends outside the floor");
  for (const o of others) {
    const ox = Math.min(r.x + r.width / 2, o.x + o.width / 2) - Math.max(r.x - r.width / 2, o.x - o.width / 2);
    const oz = Math.min(r.z + r.depth / 2, o.z + o.depth / 2) - Math.max(r.z - r.depth / 2, o.z - o.depth / 2);
    if (ox > 0.05 && oz > 0.05) p.push(`Overlaps ${o.name}`);
  }
  for (const d of r.doors) {
    const len = d.edge === "north" || d.edge === "south" ? r.width : r.depth;
    if (Math.abs(d.at) + d.width / 2 > len / 2 - 0.1) p.push(`Door on ${d.edge} edge does not fit`);
  }
  if (!r.doors.length) p.push("Room needs at least one door (exit accessibility)");
  return p;
}

async function bumpVersion(officeId: string, note: string, userId: string, baseVersion?: number) {
  return prisma.$transaction(async (tx) => {
    if (baseVersion != null) {
      const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId }, orderBy: { version: "desc" }, select: { version: true } });
      if ((latest?.version ?? 0) !== baseVersion) throw badRequest("Layout changed since you loaded it; reload and retry");
    }
    return snapshot(tx, officeId, note, userId);
  });
}

officesRouter.post("/:id/floors/:floorId/rooms", validate({ body: roomBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const floor = await prisma.floor.findFirst({ where: { id: String(req.params.floorId), officeId: office.id }, include: { rooms: true } });
  if (!floor) throw badRequest("Unknown floor");
  const b = req.body as z.infer<typeof roomBody>;
  const problems = roomProblems(b, floor, floor.rooms);
  if (problems.length) throw badRequest("Room validation failed", problems);
  const key = `${b.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}-${Date.now().toString(36)}`;
  const room = await prisma.room.create({ data: { floorId: floor.id, key, name: b.name, kind: b.kind, x: b.x, z: b.z, width: b.width, depth: b.depth, floorMaterial: b.floorMaterial, wallMaterial: b.wallMaterial, doors: b.doors } });
  const version = await bumpVersion(office.id, `Room created: ${b.name}`, sub, b.baseVersion);
  await publishEvent(cid, "office:layout-updated", { officeId: office.id, version });
  res.status(201).json({ room, version });
});

officesRouter.patch("/:id/rooms/:roomId", validate({ body: roomBody.partial() }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const room = await prisma.room.findFirst({ where: { id: String(req.params.roomId), floor: { officeId: office.id } }, include: { floor: { include: { rooms: true } } } });
  if (!room) throw badRequest("Unknown room");
  const b = req.body as Partial<z.infer<typeof roomBody>>;
  const merged = { x: b.x ?? room.x, z: b.z ?? room.z, width: b.width ?? room.width, depth: b.depth ?? room.depth, doors: (b.doors ?? room.doors) as { edge: string; at: number; width: number }[] };
  const problems = roomProblems(merged, room.floor, room.floor.rooms.filter((r) => r.id !== room.id));
  if (problems.length) throw badRequest("Room validation failed", problems);
  const { baseVersion, ...data } = b;
  const updated = await prisma.room.update({ where: { id: room.id }, data: { ...data, doors: b.doors as Prisma.InputJsonValue | undefined } });
  const version = await bumpVersion(office.id, `Room edited: ${updated.name}`, sub, baseVersion);
  await publishEvent(cid, "office:layout-updated", { officeId: office.id, version });
  res.json({ room: updated, version });
});

officesRouter.delete("/:id/rooms/:roomId", async (req, res) => {
  const { cid, sub } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const room = await prisma.room.findFirst({ where: { id: String(req.params.roomId), floor: { officeId: office.id } } });
  if (!room) throw badRequest("Unknown room");
  await prisma.room.delete({ where: { id: room.id } }); // objects keep their position (roomId → null)
  const version = await bumpVersion(office.id, `Room removed: ${room.name}`, sub);
  await publishEvent(cid, "office:layout-updated", { officeId: office.id, version });
  res.json({ version });
});

/** Restores a previous layout version (rooms + objects of the floors in that snapshot) as a NEW version. */
officesRouter.post("/:id/layout-versions/:version/rollback", async (req, res) => {
  const { cid, sub } = authOf(req);
  const office = await ownedOffice(cid, String(req.params.id));
  const v = await prisma.officeLayoutVersion.findUnique({ where: { officeId_version: { officeId: office.id, version: Number(req.params.version) } } });
  if (!v) throw badRequest("Unknown version");
  type Snap = { id: string; rooms: Prisma.RoomCreateManyInput[]; objects: Prisma.OfficeObjectCreateManyInput[] }[];
  const floors = v.snapshot as unknown as Snap;
  const version = await prisma.$transaction(async (tx) => {
    for (const f of floors) {
      if (!(await tx.floor.findUnique({ where: { id: f.id } }))) continue;
      await tx.officeObject.deleteMany({ where: { floorId: f.id } });
      await tx.room.deleteMany({ where: { floorId: f.id } });
      if (f.rooms.length) await tx.room.createMany({ data: f.rooms.map((r) => ({ ...r, doors: (r.doors ?? []) as Prisma.InputJsonValue })) });
      if (f.objects.length) await tx.officeObject.createMany({ data: f.objects.map((o) => ({ ...o, materials: (o.materials ?? {}) as Prisma.InputJsonValue, meta: (o.meta ?? {}) as Prisma.InputJsonValue })) });
    }
    return snapshot(tx, office.id, `Rollback to version ${v.version}`, sub);
  });
  await prisma.auditLog.create({ data: { userId: sub, action: "office.layout.rollback", target: office.id, data: { to: v.version, version } } });
  await publishEvent(cid, "office:layout-updated", { officeId: office.id, version });
  res.json({ version, restoredFrom: v.version });
});
