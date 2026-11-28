import { prisma, type Prisma } from "../../lib/prisma.js";
import { notFound } from "../../utils/errors.js";

export async function ownedOffice(cid: string, id: string) {
  const office = await prisma.office.findFirst({ where: { id, companyId: cid } });
  if (!office) throw notFound("Office");
  return office;
}

export async function loadLayout(officeId: string) {
  const floors = await prisma.floor.findMany({
    where: { officeId },
    orderBy: { level: "asc" },
    include: { rooms: { orderBy: { key: "asc" } }, objects: { orderBy: { createdAt: "asc" } } },
  });
  const latest = await prisma.officeLayoutVersion.findFirst({ where: { officeId }, orderBy: { version: "desc" }, select: { version: true } });
  return { officeId, version: latest?.version ?? 0, floors };
}

/** Writes a version snapshot of the current layout (used for rollback/version history). */
export async function snapshot(tx: Prisma.TransactionClient, officeId: string, note: string, userId?: string) {
  const floors = await tx.floor.findMany({ where: { officeId }, include: { rooms: true, objects: true } });
  const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId }, orderBy: { version: "desc" }, select: { version: true } });
  const version = (latest?.version ?? 0) + 1;
  await tx.officeLayoutVersion.create({
    data: { officeId, version, note, createdById: userId, snapshot: JSON.parse(JSON.stringify(floors)) as Prisma.InputJsonValue },
  });
  // retention: keep the latest 200 versions per office
  if (version > 200) await tx.officeLayoutVersion.deleteMany({ where: { officeId, version: { lte: version - 200 } } });
  return version;
}

type Footprint = { x: number; z: number; rotationY: number; scale: number; width: number; depth: number };

/** Axis-aligned footprint of a rotated object (rotation snapped to 90° steps for the bounds check). */
export function footprint(o: Footprint) {
  const quarter = Math.round(o.rotationY / (Math.PI / 2)) % 2 !== 0;
  const w = (quarter ? o.depth : o.width) * o.scale;
  const d = (quarter ? o.width : o.depth) * o.scale;
  return { minX: o.x - w / 2, maxX: o.x + w / 2, minZ: o.z - d / 2, maxZ: o.z + d / 2 };
}

export function insideFloor(f: ReturnType<typeof footprint>, floor: { width: number; depth: number }) {
  const eps = 0.01;
  return f.minX >= -floor.width / 2 - eps && f.maxX <= floor.width / 2 + eps && f.minZ >= -floor.depth / 2 - eps && f.maxZ <= floor.depth / 2 + eps;
}
