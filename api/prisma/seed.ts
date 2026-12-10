/**
 * DEVELOPMENT SEED — structural data only.
 *
 * Creates: a dev company/user, employee roles + 9 AI employees, the HQ office with three
 * floors, rooms, a furniture catalog and furniture placements, and two empty example projects
 * with PENDING tasks. It deliberately creates NO activity log entries, NO task executions,
 * NO deliverables and NO progress — those only come from real AI execution.
 *
 * Re-running for an existing owner is a no-op: preserve company data and employee identities.
 */
import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run the development seed in production.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const DEV_EMAIL = process.env.SEED_USER_EMAIL ?? "dev@nexxus.local";
const DEV_PASSWORD = process.env.SEED_USER_PASSWORD ?? "nexxus-dev-password";

// ── Furniture catalog (meters). `source: procedural` = rendered by the web app's procedural
// models until licensed GLB assets replace them (see web/public/models/ASSET_MANIFEST.md).
const catalog: Prisma.FurnitureAssetCreateInput[] = [
  { id: "desk-standard", name: "Workstation Desk", category: "desks", width: 1.6, depth: 0.8, height: 0.75, interactionPoints: [{ kind: "seat", x: 0, z: 0.75, facing: Math.PI }] },
  { id: "desk-executive", name: "Executive Desk", category: "desks", width: 2.0, depth: 0.9, height: 0.76, interactionPoints: [{ kind: "seat", x: 0, z: 0.8, facing: Math.PI }] },
  { id: "desk-reception", name: "Reception Desk", category: "desks", width: 2.4, depth: 0.8, height: 1.05 },
  { id: "table-meeting", name: "Meeting Table", category: "desks", width: 3.2, depth: 1.3, height: 0.75 },
  { id: "chair-office", name: "Ergonomic Office Chair", category: "chairs", width: 0.65, depth: 0.65, height: 1.15 },
  { id: "computer-setup", name: "Monitor, Keyboard & Mouse", category: "computers", width: 0.9, depth: 0.45, height: 0.5, placementRules: { onSurface: true } },
  { id: "server-rack", name: "Server Rack", category: "electronics", width: 0.6, depth: 1.0, height: 2.0 },
  { id: "lamp-floor", name: "Floor Lamp", category: "lighting", width: 0.4, depth: 0.4, height: 1.7 },
  { id: "plant-floor", name: "Fiddle Leaf Plant", category: "plants", width: 0.55, depth: 0.55, height: 1.5 },
  { id: "plant-small", name: "Desk Succulent", category: "plants", width: 0.2, depth: 0.2, height: 0.25, placementRules: { onSurface: true } },
  { id: "bookshelf", name: "Bookshelf", category: "storage", width: 1.2, depth: 0.4, height: 2.0 },
  { id: "cabinet-low", name: "Low Cabinet", category: "storage", width: 1.2, depth: 0.5, height: 0.8 },
  { id: "sofa-3seat", name: "Three-Seat Sofa", category: "sofas", width: 2.2, depth: 0.9, height: 0.82 },
  { id: "table-coffee", name: "Coffee Table", category: "decorations", width: 1.1, depth: 0.6, height: 0.42 },
  { id: "whiteboard", name: "Whiteboard", category: "decorations", width: 1.8, depth: 0.1, height: 1.9 },
  { id: "rug-prayer", name: "Prayer Rug", category: "decorations", width: 0.8, depth: 1.3, height: 0.01 },
  { id: "counter-kitchen", name: "Kitchen Counter", category: "kitchen", width: 2.4, depth: 0.65, height: 0.92 },
  { id: "coffee-machine", name: "Espresso Machine", category: "kitchen", width: 0.4, depth: 0.45, height: 0.5, placementRules: { onSurface: true } },
  { id: "billiard-table", name: "Billiard Table", category: "entertainment", width: 2.6, depth: 1.5, height: 0.82 },
];

type RoomDef = { key: string; name: string; kind: string; x: number; z: number; width: number; depth: number; floorMaterial?: string };
type ObjDef = { key: string; room: string; assetId: string; x: number; z: number; y?: number; rotationY?: number };

// Floors are 24 × 16 m, centered on the origin. Rooms are laid out in a 2 × 2 grid with a
// 1 m cross corridor, matching the reference composition.
const QX = 6.25, QZ = 4.25, RW = 11.5, RD = 7.5;
const quad = (sx: number, sz: number) => ({ x: sx * QX, z: sz * QZ, width: RW, depth: RD });

/** A row of desks with chairs and computers. Returns the desk keys (used as workstations). */
function deskRow(room: string, prefix: string, cx: number, cz: number, n: number, spacing = 2.0, facing = 0): ObjDef[] {
  const out: ObjDef[] = [];
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * spacing;
    const dir = facing === 0 ? 1 : -1;
    out.push({ key: `${prefix}-desk-${i + 1}`, room, assetId: "desk-standard", x, z: cz, rotationY: facing });
    out.push({ key: `${prefix}-pc-${i + 1}`, room, assetId: "computer-setup", x, z: cz - 0.12 * dir, y: 0.75, rotationY: facing });
    out.push({ key: `${prefix}-chair-${i + 1}`, room, assetId: "chair-office", x, z: cz + 0.75 * dir, rotationY: facing + Math.PI });
  }
  return out;
}

const floors: { level: number; name: string; rooms: RoomDef[]; objects: ObjDef[] }[] = [
  {
    level: 1,
    name: "L1",
    rooms: [
      { key: "programmer", name: "Programmer Department", kind: "programmer", ...quad(-1, -1) },
      { key: "design", name: "UI/UX Design Studio", kind: "design", ...quad(1, -1) },
      { key: "data-entry", name: "Data Entry Department", kind: "data-entry", ...quad(-1, 1) },
      { key: "reception", name: "Reception & Lounge", kind: "reception", ...quad(1, 1), floorMaterial: "marble-white" },
    ],
    objects: [
      ...deskRow("programmer", "prog", -6.25, -5.6, 3, 2.4),
      ...deskRow("programmer", "prog-b", -6.25, -2.2, 3, 2.4, Math.PI),
      { key: "prog-shelf", room: "programmer", assetId: "bookshelf", x: -11.4, z: -4.25, rotationY: Math.PI / 2 },
      { key: "prog-plant-1", room: "programmer", assetId: "plant-floor", x: -11.4, z: -7.4 },
      { key: "prog-plant-2", room: "programmer", assetId: "plant-floor", x: -1.2, z: -7.4 },
      { key: "prog-wb", room: "programmer", assetId: "whiteboard", x: -6.25, z: -7.9 },
      ...deskRow("design", "design", 6.25, -5.6, 2, 3.0),
      { key: "design-table", room: "design", assetId: "table-meeting", x: 6.25, z: -2.4 },
      ...[0, 1, 2].map((i) => ({ key: `design-tchair-${i}`, room: "design", assetId: "chair-office", x: 5.05 + i * 1.2, z: -1.5, rotationY: Math.PI })),
      { key: "design-wb", room: "design", assetId: "whiteboard", x: 11.9, z: -4.25, rotationY: -Math.PI / 2 },
      { key: "design-plant", room: "design", assetId: "plant-floor", x: 11.4, z: -7.4 },
      { key: "design-lamp", room: "design", assetId: "lamp-floor", x: 1.2, z: -7.4 },
      ...deskRow("data-entry", "data", -6.25, 2.6, 3, 2.4),
      { key: "data-cab-1", room: "data-entry", assetId: "cabinet-low", x: -9.2, z: 7.6 },
      { key: "data-cab-2", room: "data-entry", assetId: "cabinet-low", x: -7.8, z: 7.6 },
      { key: "data-plant", room: "data-entry", assetId: "plant-floor", x: -1.2, z: 7.4 },
      { key: "reception-desk", room: "reception", assetId: "desk-reception", x: 6.25, z: 2.1 },
      { key: "reception-pc", room: "reception", assetId: "computer-setup", x: 6.6, z: 1.95, y: 1.05 },
      { key: "reception-chair", room: "reception", assetId: "chair-office", x: 6.25, z: 1.3 },
      { key: "lounge-sofa", room: "reception", assetId: "sofa-3seat", x: 9.4, z: 7.3, rotationY: Math.PI },
      { key: "lounge-table", room: "reception", assetId: "table-coffee", x: 9.4, z: 6.0 },
      { key: "lounge-plant-1", room: "reception", assetId: "plant-floor", x: 11.4, z: 7.4 },
      { key: "lounge-plant-2", room: "reception", assetId: "plant-floor", x: 1.2, z: 7.4 },
      { key: "lounge-lamp", room: "reception", assetId: "lamp-floor", x: 7.6, z: 7.5 },
    ],
  },
  {
    level: 2,
    name: "L2",
    rooms: [
      { key: "ceo", name: "CEO Executive Office", kind: "executive", ...quad(-1, -1), floorMaterial: "wood-walnut" },
      { key: "pmo", name: "Project Management Office", kind: "project-management", ...quad(1, -1) },
      { key: "research", name: "Research Department", kind: "research", ...quad(-1, 1) },
      { key: "qa", name: "Quality Assurance", kind: "qa", ...quad(1, 1) },
    ],
    objects: [
      { key: "ceo-desk", room: "ceo", assetId: "desk-executive", x: -6.25, z: -5.4 },
      { key: "ceo-pc", room: "ceo", assetId: "computer-setup", x: -6.25, z: -5.55, y: 0.76 },
      { key: "ceo-chair", room: "ceo", assetId: "chair-office", x: -6.25, z: -4.6, rotationY: Math.PI },
      { key: "ceo-shelf-1", room: "ceo", assetId: "bookshelf", x: -8.0, z: -7.75 },
      { key: "ceo-shelf-2", room: "ceo", assetId: "bookshelf", x: -4.5, z: -7.75 },
      { key: "ceo-sofa", room: "ceo", assetId: "sofa-3seat", x: -9.6, z: -1.3, rotationY: Math.PI },
      { key: "ceo-table", room: "ceo", assetId: "table-coffee", x: -9.6, z: -2.6 },
      { key: "ceo-plant", room: "ceo", assetId: "plant-floor", x: -11.4, z: -7.4 },
      ...deskRow("pmo", "pm", 6.25, -5.6, 2, 3.0),
      { key: "pmo-table", room: "pmo", assetId: "table-meeting", x: 6.25, z: -2.2 },
      { key: "pmo-wb", room: "pmo", assetId: "whiteboard", x: 11.9, z: -4.25, rotationY: -Math.PI / 2 },
      ...deskRow("research", "res", -6.25, 2.6, 2, 3.0),
      { key: "res-shelf-1", room: "research", assetId: "bookshelf", x: -9.0, z: 7.75, rotationY: Math.PI },
      { key: "res-shelf-2", room: "research", assetId: "bookshelf", x: -7.6, z: 7.75, rotationY: Math.PI },
      { key: "res-shelf-3", room: "research", assetId: "bookshelf", x: -6.2, z: 7.75, rotationY: Math.PI },
      { key: "res-lamp", room: "research", assetId: "lamp-floor", x: -1.2, z: 7.4 },
      ...deskRow("qa", "qa", 6.25, 2.6, 2, 3.0),
      { key: "qa-cab", room: "qa", assetId: "cabinet-low", x: 6.25, z: 7.6 },
      { key: "qa-plant", room: "qa", assetId: "plant-floor", x: 11.4, z: 7.4 },
    ],
  },
  {
    level: 3,
    name: "L3",
    rooms: [
      { key: "pantry", name: "Pantry & Coffee Lounge", kind: "pantry", ...quad(-1, -1), floorMaterial: "tile-terrazzo" },
      { key: "billiard", name: "Billiard Room", kind: "recreation", ...quad(1, -1), floorMaterial: "wood-walnut" },
      { key: "prayer", name: "Prayer Room", kind: "prayer", ...quad(-1, 1), floorMaterial: "carpet-sage" },
      { key: "server", name: "Server Room", kind: "server", ...quad(1, 1), floorMaterial: "tile-raised" },
    ],
    objects: [
      { key: "pantry-counter", room: "pantry", assetId: "counter-kitchen", x: -6.25, z: -7.6 },
      { key: "pantry-coffee", room: "pantry", assetId: "coffee-machine", x: -6.9, z: -7.6, y: 0.92 },
      { key: "pantry-table", room: "pantry", assetId: "table-meeting", x: -6.25, z: -3.4 },
      ...[0, 1, 2].map((i) => ({ key: `pantry-chair-${i}`, room: "pantry", assetId: "chair-office", x: -7.45 + i * 1.2, z: -2.5, rotationY: Math.PI })),
      { key: "pantry-sofa", room: "pantry", assetId: "sofa-3seat", x: -10.6, z: -3.4, rotationY: Math.PI / 2 },
      { key: "pantry-plant", room: "pantry", assetId: "plant-floor", x: -1.2, z: -7.4 },
      { key: "billiard-table", room: "billiard", assetId: "billiard-table", x: 6.25, z: -4.25 },
      { key: "billiard-sofa", room: "billiard", assetId: "sofa-3seat", x: 6.25, z: -7.4 },
      { key: "billiard-lamp", room: "billiard", assetId: "lamp-floor", x: 11.4, z: -7.4 },
      ...[0, 1, 2, 3].map((i) => ({ key: `prayer-rug-${i}`, room: "prayer", assetId: "rug-prayer", x: -9.0 + i * 1.6, z: 4.25 })),
      { key: "prayer-shelf", room: "prayer", assetId: "cabinet-low", x: -6.25, z: 7.6 },
      ...[0, 1, 2, 3].map((i) => ({ key: `server-rack-${i}`, room: "server", assetId: "server-rack", x: 3.6 + i * 0.75, z: 4.25 })),
      ...[0, 1, 2, 3].map((i) => ({ key: `server-rack-b${i}`, room: "server", assetId: "server-rack", x: 7.4 + i * 0.75, z: 4.25 })),
    ],
  },
];

const roles = [
  { key: "ceo", title: "CEO / Executive Assistant", instructions: "You set direction, summarise status for the owner, and make prioritisation recommendations." },
  { key: "project-manager", title: "Project Manager", instructions: "You plan projects, break work into tasks with clear acceptance criteria, identify dependencies and blockers, and ask for missing requirements." },
  { key: "programmer", title: "Full Stack Programmer", instructions: "You write production-quality code with explanations, tests where relevant, and clearly state assumptions." },
  { key: "designer", title: "UI/UX Designer", instructions: "You produce design concepts, design-system specifications, user flows and interface specs in structured Markdown." },
  { key: "data-entry", title: "Data Entry Specialist", instructions: "You extract, clean, validate and structure data, and output tables (CSV/Markdown) with notes on anomalies and duplicates." },
  { key: "researcher", title: "Researcher", instructions: "You analyse provided material and produce structured research reports. Never invent sources; state when browsing is unavailable." },
  { key: "qa", title: "Quality Assurance Engineer", instructions: "You review deliverables against requirements, list defects with severity and reproduction steps, and produce QA reports." },
  { key: "interior-designer", title: "Interior Designer", instructions: "You analyse office layouts and propose renovations using only assets from the furniture catalog." },
  { key: "admin", title: "Administrative Assistant", instructions: "You organise documents, prepare summaries and support administrative workflows." },
];

const employees = [
  { name: "Aiko Tanaka", role: "ceo", color: "#A78BFA", workstation: "ceo-desk", floor: 2, personality: "Calm, decisive, big-picture.", skills: ["Strategy", "Communication"] },
  { name: "Rafael Moreno", role: "project-manager", color: "#F59E0B", workstation: "pm-desk-1", floor: 2, personality: "Organised and proactive.", skills: ["Planning", "Scrum"] },
  { name: "Kenji Sato", role: "programmer", color: "#22C55E", workstation: "prog-desk-1", floor: 1, personality: "Precise, pragmatic, test-minded.", skills: ["TypeScript", "Node.js", "React"] },
  { name: "Mira Hartono", role: "designer", color: "#EC4899", workstation: "design-desk-1", floor: 1, personality: "Curious, visual, user-focused.", skills: ["UI Design", "Design Systems"] },
  { name: "Dewi Lestari", role: "data-entry", color: "#38BDF8", workstation: "data-desk-1", floor: 1, personality: "Meticulous and fast.", skills: ["Excel", "Data Cleaning"] },
  { name: "Elena Novak", role: "researcher", color: "#14B8A6", workstation: "res-desk-1", floor: 2, personality: "Sceptical and thorough.", skills: ["Research", "Analysis"] },
  { name: "Omar Haddad", role: "qa", color: "#EF4444", workstation: "qa-desk-1", floor: 2, personality: "Detail-oriented, constructive.", skills: ["Testing", "Requirements"] },
  { name: "Yuna Park", role: "interior-designer", color: "#8B5CF6", workstation: "design-desk-2", floor: 1, personality: "Warm, spatially minded.", skills: ["Space Planning"] },
  { name: "Sofia Rahman", role: "admin", color: "#FB923C", workstation: "reception-desk", floor: 1, personality: "Friendly and reliable.", skills: ["Documentation", "Scheduling"] },
];

async function main() {
  // Never reset an existing company. In particular, preserve employee IDs, settings and assets.
  const existing = await prisma.user.findUnique({ where: { email: DEV_EMAIL } });
  if (existing) {
    console.log("Seed skipped: owner already exists; company data was preserved.");
    return;
  }

  for (const a of catalog) await prisma.furnitureAsset.upsert({ where: { id: a.id }, create: a, update: a });

  const company = await prisma.company.create({ data: { name: "Nexxus Corp", level: 1, xp: 0 } });
  await prisma.user.create({
    data: { email: DEV_EMAIL, name: "Nexxus Owner", role: "OWNER", companyId: company.id, passwordHash: await argon2.hash(DEV_PASSWORD, { type: argon2.argon2id }) },
  });
  await prisma.aIProvider.create({
    data: { companyId: company.id, key: "primary", name: "9router gateway", baseUrl: null, apiKeyEnv: "AI_PROVIDER_API_KEY", priority: 0 },
  });

  const office = await prisma.office.create({ data: { companyId: company.id, name: "Headquarters", location: "Jakarta" } });
  const objectIds = new Map<string, string>();
  const floorIds = new Map<number, string>();
  for (const f of floors) {
    const floor = await prisma.floor.create({ data: { officeId: office.id, level: f.level, name: f.name, elevation: (f.level - 1) * 3.6, width: 24, depth: 16 } });
    floorIds.set(f.level, floor.id);
    const roomIds = new Map<string, string>();
    for (const r of f.rooms) {
      const room = await prisma.room.create({ data: { floorId: floor.id, key: r.key, name: r.name, kind: r.kind, x: r.x, z: r.z, width: r.width, depth: r.depth, floorMaterial: r.floorMaterial ?? "wood-oak" } });
      roomIds.set(r.key, room.id);
    }
    for (const o of f.objects) {
      const obj = await prisma.officeObject.create({
        data: { floorId: floor.id, roomId: roomIds.get(o.room), assetId: o.assetId, x: o.x, y: o.y ?? 0, z: o.z, rotationY: o.rotationY ?? 0, meta: { key: o.key } },
      });
      objectIds.set(o.key, obj.id);
    }
  }
  await prisma.$transaction(async (tx) => {
    const floorsSnap = await tx.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true } });
    await tx.officeLayoutVersion.create({ data: { officeId: office.id, version: 1, note: "Initial development layout (seed)", snapshot: JSON.parse(JSON.stringify(floorsSnap)) } });
  });

  const roleIds = new Map<string, string>();
  for (const r of roles) roleIds.set(r.key, (await prisma.employeeRole.create({ data: { ...r, companyId: company.id } })).id);

  const empIds = new Map<string, string>();
  for (const e of employees) {
    const ws = objectIds.get(e.workstation);
    const emp = await prisma.employee.create({
      data: {
        companyId: company.id,
        roleId: roleIds.get(e.role)!,
        name: e.name,
        accentColor: e.color,
        personality: e.personality,
        workstationId: ws,
        skills: { create: e.skills.map((name) => ({ name })) },
        // Initial state is IDLE at the workstation — not a fabricated activity.
        state: { create: { status: "IDLE", activity: "idle", floorId: floorIds.get(e.floor), simulated: false } },
      },
    });
    empIds.set(e.role, emp.id);
  }

  // Example projects: empty plans with PENDING tasks. Progress is 0% until real work completes.
  const p1 = await prisma.project.create({ data: { companyId: company.id, name: "Company Profile Website", description: "[seed] Example project. Start tasks to have employees actually work on them.", status: "PLANNING" } });
  const p2 = await prisma.project.create({ data: { companyId: company.id, name: "Q4 Market Research", description: "[seed] Example project.", status: "PLANNING" } });
  const t1 = await prisma.task.create({ data: { companyId: company.id, projectId: p1.id, assigneeId: empIds.get("designer"), title: "Define design system for the company profile site", kind: "design", priority: "HIGH", description: "Colour palette, typography scale, spacing and component list." } });
  await prisma.task.create({ data: { companyId: company.id, projectId: p1.id, assigneeId: empIds.get("programmer"), title: "Implement landing page skeleton", kind: "code", description: "Next.js page structure following the design system.", dependsOn: { create: { dependsOnId: t1.id } } } });
  await prisma.task.create({ data: { companyId: company.id, projectId: p1.id, assigneeId: empIds.get("qa"), title: "Write QA checklist for the landing page", kind: "test", priority: "LOW" } });
  await prisma.task.create({ data: { companyId: company.id, projectId: p2.id, assigneeId: empIds.get("researcher"), title: "Outline research questions for Q4 market study", kind: "research" } });

  console.log(`Seeded dev company "${company.name}". Sign in using the configured seed credentials.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
