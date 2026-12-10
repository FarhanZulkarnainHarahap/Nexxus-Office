/**
 * Copies an office layout between databases as a JSON snapshot (floors → rooms → furniture), so the
 * "Nexxus HQ" built and hand-tuned in development (scripts/create-hq.ts, add-terrace, add-room-decor
 * and Build Mode edits) can be recreated exactly in production.
 *
 *   npx tsx scripts/office-snapshot.ts export --office "Nexxus HQ" --levels 1-3 --out scripts/data/nexxus-hq.layout.json
 *   npx tsx scripts/office-snapshot.ts import --file scripts/data/nexxus-hq.layout.json [--default] [--dry-run]
 *   npx tsx scripts/office-snapshot.ts assign --office "Nexxus HQ" [--dry-run]
 *
 * import — NON-DESTRUCTIVE: creates a NEW office (aborts if one with that name exists), records layout
 *   version 1, and with --default makes it the company's default office. Other offices are untouched.
 * assign — seats every employee who has no desk in that office at a free desk of the room for their
 *   role (ceo → CEO office, programmer → Programmer Department, …). Prints the previous desk ids first
 *   so the move can be reversed. Employees already seated in the office are left alone.
 *
 * Company: the only company in the database, else the one of SEED_USER_EMAIL (dev@nexxus.local).
 */
import fs from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const DRY = process.argv.includes("--dry-run");
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

type SnapObject = { room: string | null; assetId: string; x: number; y: number; z: number; rotationY: number; scale: number; materials: unknown; meta: unknown };
type SnapRoom = { key: string; name: string; kind: string; x: number; z: number; width: number; depth: number; floorMaterial: string; wallMaterial: string; doors: unknown };
type SnapFloor = { level: number; name: string; elevation: number; width: number; depth: number; rooms: SnapRoom[]; objects: SnapObject[] };
type Snapshot = { office: { name: string; location: string }; floors: SnapFloor[] };

/** Role key → room keys whose desks suit it, in order of preference (Nexxus HQ room keys). */
const ROLE_ROOMS: Record<string, string[]> = {
  ceo: ["ceo"], "project-manager": ["pm"], programmer: ["programmer"], designer: ["design"], "data-entry": ["data-entry"],
  researcher: ["research"], qa: ["qa"], "interior-designer": ["interior"], admin: ["reception", "admin"],
};
const DESK = /^desk-/;

async function companyId() {
  const companies = await prisma.company.findMany({ select: { id: true } });
  if (companies.length === 1) return companies[0]!.id;
  return (await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } })).companyId;
}

async function exportOffice() {
  const name = arg("office") ?? "Nexxus HQ", out = arg("out");
  const [lo, hi] = (arg("levels") ?? "1-99").split("-").map(Number);
  if (!out) throw new Error("--out <file> is required");
  const office = await prisma.office.findFirstOrThrow({ where: { companyId: await companyId(), name } });
  const floors = await prisma.floor.findMany({ where: { officeId: office.id, level: { gte: lo, lte: hi ?? lo } }, orderBy: { level: "asc" }, include: { rooms: true, objects: { orderBy: { createdAt: "asc" } } } });
  const snap: Snapshot = {
    office: { name: office.name, location: office.location },
    floors: floors.map((f) => {
      const keyOf = new Map(f.rooms.map((r) => [r.id, r.key]));
      return {
        level: f.level, name: f.name, elevation: f.elevation, width: f.width, depth: f.depth,
        rooms: f.rooms.sort((a, b) => a.key.localeCompare(b.key)).map((r) => ({ key: r.key, name: r.name, kind: r.kind, x: r.x, z: r.z, width: r.width, depth: r.depth, floorMaterial: r.floorMaterial, wallMaterial: r.wallMaterial, doors: r.doors })),
        objects: f.objects.map((o) => ({ room: o.roomId ? keyOf.get(o.roomId) ?? null : null, assetId: o.assetId, x: o.x, y: o.y, z: o.z, rotationY: o.rotationY, scale: o.scale, materials: o.materials, meta: o.meta })),
      };
    }),
  };
  fs.writeFileSync(out, JSON.stringify(snap, null, 1) + "\n");
  console.log(`Exported "${name}" L${floors.map((f) => f.level).join(", L")}: ${floors.map((f) => `${f.rooms.length} rooms/${f.objects.length} objects`).join(" · ")} → ${out}`);
}

async function importOffice() {
  const file = arg("file");
  if (!file) throw new Error("--file <snapshot.json> is required");
  const snap = JSON.parse(fs.readFileSync(file, "utf8")) as Snapshot;
  const cid = await companyId();
  const name = arg("name") ?? snap.office.name;
  const existing = await prisma.office.findFirst({ where: { companyId: cid, name } });
  if (existing) {
    console.log(`"${name}" already exists (${existing.id}) — nothing imported.`);
    return;
  }
  const assets = new Set((await prisma.furnitureAsset.findMany({ select: { id: true } })).map((a) => a.id));
  const missing = [...new Set(snap.floors.flatMap((f) => f.objects.map((o) => o.assetId)).filter((id) => !assets.has(id)))];
  if (missing.length) throw new Error(`Unknown assets: ${missing.join(", ")} — run scripts/sync-assets.ts first (nothing changed)`);
  for (const f of snap.floors) console.log(`L${f.level} ${f.width}×${f.depth} m: ${f.rooms.map((r) => r.name).join(", ")} (${f.objects.length} objects)`);
  if (DRY) return;
  const owner = await prisma.user.findFirst({ where: { companyId: cid, role: "OWNER" }, orderBy: { createdAt: "asc" } });
  const office = await prisma.$transaction(async (tx) => {
    const o = await tx.office.create({ data: { companyId: cid, name, location: snap.office.location } });
    for (const f of snap.floors) {
      const floor = await tx.floor.create({ data: { officeId: o.id, level: f.level, name: f.name, elevation: f.elevation, width: f.width, depth: f.depth } });
      const ids = new Map<string, string>();
      for (const r of f.rooms) {
        const room = await tx.room.create({ data: { floorId: floor.id, key: r.key, name: r.name, kind: r.kind, x: r.x, z: r.z, width: r.width, depth: r.depth, floorMaterial: r.floorMaterial, wallMaterial: r.wallMaterial, doors: r.doors as Prisma.InputJsonValue } });
        ids.set(r.key, room.id);
      }
      await tx.officeObject.createMany({
        data: f.objects.map((x) => ({ floorId: floor.id, roomId: x.room ? ids.get(x.room) ?? null : null, assetId: x.assetId, x: x.x, y: x.y, z: x.z, rotationY: x.rotationY, scale: x.scale, materials: x.materials as Prisma.InputJsonValue, meta: x.meta as Prisma.InputJsonValue })),
      });
    }
    const floors = await tx.floor.findMany({ where: { officeId: o.id }, include: { rooms: true, objects: true } });
    await tx.officeLayoutVersion.create({ data: { officeId: o.id, version: 1, note: `Imported layout snapshot (${snap.floors.length} floors)`, snapshot: JSON.parse(JSON.stringify(floors)), createdById: owner?.id } });
    if (process.argv.includes("--default")) await tx.company.update({ where: { id: cid }, data: { defaultOfficeId: o.id } });
    return o;
  });
  console.log(`✓ created "${name}" (${office.id})${process.argv.includes("--default") ? " and made it the default office" : ""}`);
}

async function assign() {
  const cid = await companyId();
  const office = await prisma.office.findFirstOrThrow({ where: { companyId: cid, name: arg("office") ?? "Nexxus HQ" } });
  const desks = await prisma.officeObject.findMany({ where: { floor: { officeId: office.id }, assetId: { in: ["desk-standard", "desk-executive", "desk-standing", "desk-reception"] } }, include: { room: { select: { key: true } } }, orderBy: [{ floor: { level: "asc" } }, { createdAt: "asc" }] });
  const deskIds = new Set(desks.map((d) => d.id));
  const employees = await prisma.employee.findMany({ where: { companyId: cid }, include: { role: { select: { key: true } } }, orderBy: { createdAt: "asc" } });
  const taken = new Set(employees.map((e) => e.workstationId).filter((id): id is string => !!id && deskIds.has(id)));
  // a desk keyed in create-hq ("f2-prog-desk-1"…) is the role's main seat; take it first
  const ordered = (room: string) => desks.filter((d) => d.room?.key === room && DESK.test(d.assetId)).sort((a, b) => Number(!(a.meta as { key?: string })?.key?.startsWith("f")) - Number(!(b.meta as { key?: string })?.key?.startsWith("f")));
  const moves: { id: string; name: string; from: string | null; to: string }[] = [];
  for (const e of employees) {
    if (e.workstationId && deskIds.has(e.workstationId)) continue;
    const desk = (ROLE_ROOMS[e.role.key] ?? []).flatMap(ordered).find((d) => !taken.has(d.id));
    if (!desk) {
      console.log(`- ${e.name} (${e.role.key}): no free desk for this role in "${office.name}" — left unchanged`);
      continue;
    }
    taken.add(desk.id);
    moves.push({ id: e.id, name: e.name, from: e.workstationId, to: desk.id });
    console.log(`→ ${e.name.padEnd(16)} ${e.role.key.padEnd(18)} ${desk.room?.key}`);
  }
  console.log(`Previous desks (to undo): ${JSON.stringify(moves.map(({ id, from }) => ({ id, workstationId: from })))}`);
  if (DRY || !moves.length) return;
  await prisma.$transaction(moves.map((m) => prisma.employee.update({ where: { id: m.id }, data: { workstationId: m.to } })));
  console.log(`✓ ${moves.length} employee(s) seated in "${office.name}"`);
}

const cmd = process.argv[2];
const run = cmd === "export" ? exportOffice : cmd === "import" ? importOffice : cmd === "assign" ? assign : null;
if (!run) {
  console.error("usage: office-snapshot.ts export|import|assign …");
  process.exit(2);
}
run().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
