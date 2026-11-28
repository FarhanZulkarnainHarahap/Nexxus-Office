import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { publishEvent } from "../../sockets/events.js";
import { footprint, insideFloor, snapshot } from "../office/office.service.js";

export const furnitureRouter = Router();
export const officeObjectsRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(80) });

const listQuery = z.object({ category: z.string().max(40).optional(), q: z.string().max(80).optional() });
furnitureRouter.get("/", validate({ query: listQuery }), async (_req, res) => {
  const q = res.locals.query as z.infer<typeof listQuery>;
  const items = await prisma.furnitureAsset.findMany({
    where: { category: q.category, name: q.q ? { contains: q.q, mode: "insensitive" } : undefined },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  res.json({ items });
});

furnitureRouter.get("/categories", async (_req, res) => {
  const rows = await prisma.furnitureAsset.groupBy({ by: ["category"], _count: true, orderBy: { category: "asc" } });
  res.json({ items: rows.map((r) => ({ id: r.category, count: r._count })) });
});

furnitureRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  const a = await prisma.furnitureAsset.findUnique({ where: { id: String(req.params.id) } });
  if (!a) throw notFound("Furniture asset");
  res.json(a);
});

// ── Individual office objects ──

async function ownedFloor(cid: string, floorId: string) {
  const floor = await prisma.floor.findFirst({ where: { id: floorId, office: { companyId: cid } } });
  if (!floor) throw badRequest("Unknown floor");
  return floor;
}

const objectBody = z.object({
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

async function validatePlacement(cid: string, o: z.infer<typeof objectBody>) {
  const floor = await ownedFloor(cid, o.floorId);
  const asset = await prisma.furnitureAsset.findUnique({ where: { id: o.assetId } });
  if (!asset) throw badRequest("Unknown asset");
  if (o.roomId && !(await prisma.room.count({ where: { id: o.roomId, floorId: floor.id } }))) throw badRequest("Room not on this floor");
  if (!insideFloor(footprint({ ...o, width: asset.width, depth: asset.depth }), floor)) throw badRequest("Object is outside the floor bounds");
  return floor;
}

officeObjectsRouter.post("/", validate({ body: objectBody }), async (req, res) => {
  const { cid } = authOf(req);
  const b = req.body as z.infer<typeof objectBody>;
  const floor = await validatePlacement(cid, b);
  const obj = await prisma.officeObject.create({ data: { ...b, materials: b.materials as Prisma.InputJsonValue } });
  await prisma.$transaction((tx) => snapshot(tx, floor.officeId, `Placed ${b.assetId}`, authOf(req).sub));
  await publishEvent(cid, "office:layout-updated", { officeId: floor.officeId, objectId: obj.id, op: "create" });
  res.status(201).json(obj);
});

officeObjectsRouter.patch("/:id", validate({ params: idParam, body: objectBody.partial() }), async (req, res) => {
  const { cid } = authOf(req);
  const existing = await prisma.officeObject.findFirst({ where: { id: String(req.params.id), floor: { office: { companyId: cid } } } });
  if (!existing) throw notFound("Office object");
  const merged = objectBody.parse({ ...existing, roomId: existing.roomId, materials: existing.materials, ...req.body });
  const floor = await validatePlacement(cid, merged);
  const obj = await prisma.officeObject.update({ where: { id: existing.id }, data: { ...merged, materials: merged.materials as Prisma.InputJsonValue } });
  await prisma.$transaction((tx) => snapshot(tx, floor.officeId, `Edited ${obj.assetId}`, authOf(req).sub));
  await publishEvent(cid, "office:layout-updated", { officeId: floor.officeId, objectId: obj.id, op: "update" });
  res.json(obj);
});

officeObjectsRouter.delete("/:id", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  const existing = await prisma.officeObject.findFirst({ where: { id: String(req.params.id), floor: { office: { companyId: cid } } }, include: { floor: true } });
  if (!existing) throw notFound("Office object");
  await prisma.officeObject.delete({ where: { id: existing.id } });
  await prisma.$transaction((tx) => snapshot(tx, existing.floor.officeId, `Removed ${existing.assetId}`, authOf(req).sub));
  await publishEvent(cid, "office:layout-updated", { officeId: existing.floor.officeId, objectId: existing.id, op: "delete" });
  res.status(204).end();
});
