/**
 * Phase 4–5 correction: adds the L3 executive terrace to an existing "Nexxus HQ" without
 * rebuilding the office. Idempotent (no-op if a terrace exists) and versioned (rollback-able).
 *
 * Layout change: the Relaxation Lounge (L3, x −6…1, z −0.5…9) is shortened to z −0.5…4.5 and an
 * outdoor terrace takes z 4.5…9 along the south façade (railings instead of the window wall).
 * Billiard pendant lamps are added as ceiling fixtures (visible only with ceilings enabled).
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const PI = Math.PI;

async function main() {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } });
  const office = await prisma.office.findFirst({ where: { companyId: user.companyId, name: "Nexxus HQ" } });
  if (!office) throw new Error("Nexxus HQ not found — run npm run layout:hq first");
  const floor = await prisma.floor.findFirstOrThrow({ where: { officeId: office.id, level: 3 }, include: { rooms: true } });
  if (floor.rooms.some((r) => r.kind === "terrace")) return void console.log("Terrace already present — nothing changed.");
  const lounge = floor.rooms.find((r) => r.key === "relax");
  if (!lounge) throw new Error("Relaxation Lounge not found on L3 (layout was customised) — add the terrace in Build Mode instead");

  await prisma.$transaction(async (tx) => {
    await tx.officeObject.deleteMany({ where: { roomId: lounge.id } });
    await tx.room.update({ where: { id: lounge.id }, data: { z: 2.0, depth: 5, doors: [{ edge: "north", at: 0, width: 2 }, { edge: "south", at: 1.8, width: 1.6 }] } });
    const terrace = await tx.room.create({ data: { floorId: floor.id, key: "terrace", name: "Executive Terrace", kind: "terrace", x: -2.5, z: 6.75, width: 7, depth: 4.5, floorMaterial: "deck", wallMaterial: "glass", doors: [{ edge: "north", at: 1.8, width: 1.6 }] } });
    const L = (roomId: string, assetId: string, x: number, z: number, rotationY = 0, y = 0) => ({ floorId: floor.id, roomId, assetId, x, y, z, rotationY, meta: { key: `phase4-${assetId}-${x}-${z}` } as Prisma.InputJsonValue });
    await tx.officeObject.createMany({
      data: [
        // compact lounge
        L(lounge.id, "rug-lounge", -2.5, 2.2), L(lounge.id, "sofa-lounge", -2.5, 3.5, PI), L(lounge.id, "armchair-midcentury", -4.6, 1.8, PI / 2), L(lounge.id, "armchair-midcentury", -0.4, 1.8, -PI / 2),
        L(lounge.id, "ottoman", -2.5, 1.6), L(lounge.id, "shelves-display", -0.3, 0.0), L(lounge.id, "plant-floor-large", -5.5, 0.0), L(lounge.id, "lamp-floor-arc", 0.1, 3.9, -PI / 2),
        // terrace: outdoor seating, greenery, lighting
        L(terrace.id, "table-dining-round", -4.0, 6.9), L(terrace.id, "chair-dining", -4.0, 5.95, 0), L(terrace.id, "chair-dining", -4.0, 7.85, PI), L(terrace.id, "chair-dining", -4.95, 6.9, PI / 2), L(terrace.id, "chair-dining", -3.05, 6.9, -PI / 2),
        L(terrace.id, "sofa-modern", -0.6, 8.3, PI), L(terrace.id, "table-coffee-round", -0.6, 7.1), L(terrace.id, "armchair-modern", 0.4, 6.0, -PI / 2),
        L(terrace.id, "planter-tree", -5.5, 8.4), L(terrace.id, "planter-tree", 0.5, 8.4), L(terrace.id, "plant-floor-large", -5.5, 5.1), L(terrace.id, "plant-floor-medium", -2.2, 8.5),
        L(terrace.id, "lamp-floor", -2.2, 5.1), L(terrace.id, "lamp-floor", 0.6, 5.1),
      ],
    });
    // billiard pendants (ceiling fixtures)
    const billiard = floor.rooms.find((r) => r.key === "billiard");
    if (billiard) await tx.officeObject.createMany({ data: [L(billiard.id, "lamp-ceiling", billiard.x - 0.6, billiard.z - 0.6, 0, 1.85), L(billiard.id, "lamp-ceiling", billiard.x + 0.6, billiard.z - 0.6, 0, 1.85)] });
    const floors = await tx.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true } });
    const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId: office.id }, orderBy: { version: "desc" }, select: { version: true } });
    await tx.officeLayoutVersion.create({ data: { officeId: office.id, version: (latest?.version ?? 0) + 1, note: "Phase 4–5: executive terrace + billiard pendants", snapshot: JSON.parse(JSON.stringify(floors)) } });
  });
  console.log("Executive terrace added to Nexxus HQ L3 (new layout version; roll back from Company → Layout history).");
}
main().finally(() => prisma.$disconnect());
