/**
 * Adds two departments to "Nexxus HQ" on L4: **Developers** ("Ship code faster, from scaffold to QA")
 * and **Design** ("UI that never looks templated"), six AI employees each.
 *
 * ADDITIVE + IDEMPOTENT:
 *   • uses the existing level-4 floor (creates a 24 × 16 m L4 only if the office has none);
 *     existing rooms/objects on that floor are never moved or deleted; aborts if a new room
 *     would overlap one,
 *   • rooms/furniture are added once (keyed "l4-dev-hub" …) and recorded as a new layout version
 *     (roll back from Company → Layout history),
 *   • employees are matched by name and never duplicated; groups are upserted by key.
 *
 * Employees reuse existing role keys so they get that role's real tools (ROLE_TOOLS); the card
 * specialisation lives in personality / instructions / skills and only promises what those tools
 * can actually do (no network, no browser, no image rendering).
 *
 *   npx tsx scripts/add-departments.ts            # apply
 *   npx tsx scripts/add-departments.ts --dry-run  # print the plan only
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const PI = Math.PI;
const DRY = process.argv.includes("--dry-run");
const AVATARS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/public/avatars");

type Door = { edge: "north" | "south" | "east" | "west"; at: number; width: number };
type RoomDef = { key: string; name: string; kind: string; x0: number; x1: number; z0: number; z1: number; floorMaterial: string; walls?: "glass" | "solid"; doors: Door[] };
type Obj = { key: string; room: string; assetId: string; x: number; y: number; z: number; rotationY: number };

const rooms: RoomDef[] = [];
const objects: Obj[] = [];
let n = 0;
function room(r: RoomDef) {
  rooms.push(r);
  const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, hw = (r.x1 - r.x0) / 2, hd = (r.z1 - r.z0) / 2;
  const put = (assetId: string, lx: number, lz: number, rot = 0, y = 0, key?: string) => {
    const k = key ?? `${r.key}-${assetId}-${++n}`;
    objects.push({ key: k, room: r.key, assetId, x: cx + lx, y, z: cz + lz, rotationY: rot });
    return k;
  };
  return { put, hw, hd };
}

/** Same workstation recipe as create-hq.ts: desk, screen(s) on top, chair on the user side (+z at rot 0). */
function workstation(put: ReturnType<typeof room>["put"], lx: number, lz: number, rot: number, key: string, setup = "computer-setup", extras = false) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = (dx: number, dz: number): [number, number] => [lx + dx * c + dz * s, lz - dx * s + dz * c];
  put("desk-standard", lx, lz, rot, 0, key);
  put(setup, ...local(0, -0.1), rot, 0.75);
  put("chair-office", ...local(0, 0.72), rot + PI);
  if (extras) {
    put("plant-succulent", ...local(-0.62, -0.18), rot, 0.75);
    put("notepads", ...local(0.55, 0.12), rot + 0.3, 0.75);
  }
  return key;
}

// ═══════════════ L4 plan (24 × 16 m: x −12…12, z −8…8; corridor z −1.5…0) ═══════════════
const devDesks: string[] = [];
const designDesks: string[] = [];
{
  const { put, hw, hd } = room({ key: "l4-dev-hub", name: "Developers Hub", kind: "programmer", x0: -8, x1: 4, z0: -8, z1: -1.5, floorMaterial: "wood-oak", doors: [{ edge: "south", at: 4, width: 1.2 }] });
  [-2.2, 0, 2.2].forEach((x, i) => devDesks.push(workstation(put, x, -1.35, 0, `l4-dev-desk-${i + 1}`, i === 1 ? "computer-dual" : "computer-triple", i === 0)));
  [-2.2, 0, 2.2].forEach((x, i) => devDesks.push(workstation(put, x, 1.55, PI, `l4-dev-desk-${i + 4}`, "computer-dual")));
  put("whiteboard", 0, -hd + 0.14, 0, 0.85);
  put("bookshelf", -hw + 0.25, 0.3, PI / 2);
  put("plant-floor-large", hw - 0.5, -hd + 0.5);
  put("plant-floor-medium", -hw + 0.5, hd - 0.5);
  put("headphones", 2.05, -1.05, 0.4, 0.75);
  put("desktop-pc", -2.95, -1.3);
}
{
  const { put, hd } = room({ key: "l4-core", name: "Elevator & Stairs", kind: "core", x0: 4, x1: 8, z0: -8, z1: -1.5, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "south", at: -0.8, width: 1.6 }] });
  put("elevator", -0.8, -hd + 0.28, 0);
}
{
  const { put, hw, hd } = room({ key: "l4-pantry", name: "Dev Pantry", kind: "pantry", x0: 8, x1: 12, z0: -8, z1: -1.5, floorMaterial: "tile-terrazzo", doors: [{ edge: "south", at: 0, width: 1.1 }] });
  put("coffee-cart", 0, -hd + 0.45, 0);
  put("table-coffee-round", 0, 0.6);
  put("armchair-modern", -1.1, 0.6, PI / 2);
  put("armchair-modern", 1.1, 0.6, -PI / 2);
  put("plant-floor-medium", hw - 0.5, hd - 0.5);
}
{
  const { put, hw, hd } = room({ key: "l4-design-studio", name: "Design Studio", kind: "design", x0: -12, x1: 0, z0: 0, z1: 8, floorMaterial: "parquet", doors: [{ edge: "north", at: 3, width: 1.2 }] });
  [-2.4, 0, 2.4].forEach((x, i) => designDesks.push(workstation(put, x, -1.9, 0, `l4-design-desk-${i + 1}`, i === 1 ? "computer-dual" : "computer-triple", i === 2)));
  [-2.4, 0, 2.4].forEach((x, i) => designDesks.push(workstation(put, x, 1.0, PI, `l4-design-desk-${i + 4}`, "computer-dual")));
  put("lamp-desk", -1.85, -2.05, 0, 0.75);
  put("lamp-desk", 0.55, 1.15, PI, 0.75);
  put("shelves-display", -hw + 0.4, -1.4, PI / 2);
  put("whiteboard", hw - 0.14, 0.2, -PI / 2, 0.85);
  put("armchair-midcentury", hw - 1.0, 3.0, PI);
  put("table-side", hw - 1.9, 3.3);
  put("plant-floor-large", -hw + 0.5, hd - 0.5);
  put("plant-floor-medium", hw - 0.5, -hd + 0.5);
}
{
  const { put, hw, hd } = room({ key: "l4-sprint-room", name: "Sprint Room", kind: "breakout", x0: 0, x1: 12, z0: 0, z1: 8, floorMaterial: "wood-walnut", doors: [{ edge: "north", at: 1, width: 2.0 }] });
  put("table-meeting", -2.5, -0.6);
  for (const x of [-1.1, 0, 1.1]) {
    put("chair-conference", -2.5 + x, -1.5, 0);
    put("chair-conference", -2.5 + x, 0.3, PI);
  }
  put("display-presentation", -2.5, -hd + 0.15, 0, 0.75);
  put("rug-lounge", 3.2, 1.8);
  put("sofa-modern", 3.2, 3.2, PI);
  put("table-coffee-round", 3.2, 1.6);
  put("armchair-modern", 1.6, 1.6, PI / 2);
  put("armchair-modern", 4.8, 1.6, -PI / 2);
  put("lamp-floor-arc", -hw + 0.6, 3.3, PI / 2);
  put("plant-floor-large", hw - 0.5, -hd + 0.5);
  put("plant-floor-medium", -hw + 0.5, -hd + 0.5);
}

// ═══════════════ People ═══════════════
type Hire = { name: string; role: string; model: string; color: string; personality: string; skills: string[]; instructions: string };
const NO_NET = "You have no internet, browser or shell access: work only from files and messages you are given, and say so plainly when something needs to be run or checked outside this office.";
const developers: Hire[] = [
  {
    name: "Raka Pratama", role: "programmer", model: "hoodie-man", color: "#22C55E", personality: "Methodical planner; writes the failing test first.", skills: ["Planning", "TDD", "TypeScript", "Refactoring"],
    instructions: `Superpowers lead: break work into small plans, write tests before code, then implement and refactor. Deliver code as a package with its tests and a short plan. ${NO_NET}`,
  },
  {
    name: "Nadia Kusuma", role: "researcher", model: "sweater-woman", color: "#0EA5E9", personality: "Precise about versions; cites the source of every answer.", skills: ["Documentation", "API research", "Version checks"],
    instructions: `Context7 role: answer library/API questions from the documentation files you are given, quote the exact version they describe, and flag when a doc may be outdated or missing. ${NO_NET}`,
  },
  {
    name: "Bima Santoso", role: "programmer", model: "polo-man", color: "#F97316", personality: "Integration-minded; thinks in tool contracts and schemas.", skills: ["MCP", "API integration", "JSON Schema", "Node.js"],
    instructions: `MCP Builder: design and write Model Context Protocol servers that connect Claude to a tool — tool schemas, handlers, auth notes and a README. You write the code; the user runs and connects it. ${NO_NET}`,
  },
  {
    name: "Laras Wibowo", role: "programmer", model: "hijab-tunic", color: "#84CC16", personality: "Tidy and template-driven; documents everything.", skills: ["Skill authoring", "Prompt design", "Markdown", "Scaffolding"],
    instructions: `Skill Creator: scaffold reusable Claude skills (SKILL.md with frontmatter, instructions, examples, helper scripts) packaged as a ZIP the user can install. ${NO_NET}`,
  },
  {
    name: "Dimas Hakim", role: "qa", model: "qa-engineer", color: "#EF4444", personality: "Skeptical tester; reproduces before reporting.", skills: ["Web testing", "Playwright", "Test plans", "Bug reports"],
    instructions: `Webapp Testing: review web app code and write browser test plans and Playwright test scripts with clear repro steps. You cannot open a browser here — tests are written for the user to run, never reported as passed. ${NO_NET}`,
  },
  {
    name: "Putri Anjani", role: "researcher", model: "researcher", color: "#A855F7", personality: "Remembers context; keeps the team's notes in order.", skills: ["Knowledge base", "Session summaries", "Decision logs"],
    instructions: `Claude-Mem role: keep the team's memory — summarise sessions, decisions and open questions into concise notes so work can resume across sessions. Only record what actually happened. ${NO_NET}`,
  },
];
const designers: Hire[] = [
  {
    name: "Alya Rahmawati", role: "programmer", model: "ui-ux-designer", color: "#EC4899", personality: "Bold visual taste; allergic to generic templates.", skills: ["React", "Tailwind CSS", "Frontend design", "Typography"],
    instructions: `frontend-design: build distinctive React + Tailwind UI with a clear visual direction (type, colour, spacing, motion) — never stock-template looks. Deliver components as a code package. ${NO_NET}`,
  },
  {
    name: "Fajar Nugroho", role: "programmer", model: "batik-man", color: "#D97706", personality: "Fast prototyper; ships self-contained pages.", skills: ["HTML artifacts", "shadcn/ui", "Prototyping"],
    instructions: `web-artifacts: produce self-contained HTML artifacts using shadcn/ui-style components, packaged so they open directly in a browser. ${NO_NET}`,
  },
  {
    name: "Citra Lestari", role: "designer", model: "hijab-blazer", color: "#F43F5E", personality: "Composition-first; thinks in grids and colour.", skills: ["Visual design", "Poster layout", "Print (PDF)"],
    instructions: `canvas-design: compose visual pieces (posters, covers, one-pagers) as layouts and wireframes with exact sizes, colours and type for export to PNG/PDF. Describe the export steps; don't claim a rendered file you didn't produce. ${NO_NET}`,
  },
  {
    name: "Kevin Tan", role: "programmer", model: "programmer", color: "#14B8A6", personality: "Playful and mathematical; loves systems that surprise.", skills: ["p5.js", "Generative art", "Creative coding"],
    instructions: `algorithmic-art: write generative p5.js sketches (seeded, parameterised, documented) delivered as a runnable HTML + JS package. ${NO_NET}`,
  },
  {
    name: "Sarah Wijaya", role: "designer", model: "interior-designer", color: "#6366F1", personality: "Systems thinker; consistency over one-offs.", skills: ["Design systems", "UX research", "Accessibility", "Design tokens"],
    instructions: `ui-ux-pro-max: define full design systems — tokens, components, states, accessibility rules — and wireframe flows that follow them. ${NO_NET}`,
  },
  {
    name: "Yoga Prasetyo", role: "designer", model: "administrative-assistant", color: "#FACC15", personality: "Witty storyteller; keeps animations short and readable.", skills: ["Motion design", "GIF storyboards", "Slack emoji"],
    instructions: `slack-gif: storyboard Slack-ready animated GIFs (frames, timing, 128 px / 2 MB limits, loop) and write the frame spec or code to render them. This office can't render GIFs itself — say so. ${NO_NET}`,
  },
];

const GROUPS = [
  { key: "dept-developers", name: "Developers", description: "Ship code faster, from scaffold to QA", people: developers, desks: devDesks },
  { key: "dept-design", name: "Design", description: "UI that never looks templated", people: designers, desks: designDesks },
];

// ═══════════════ apply ═══════════════
async function main() {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } });
  const companyId = user.companyId;
  const office = await prisma.office.findFirst({ where: { companyId, name: "Nexxus HQ" } });
  if (!office) throw new Error("Nexxus HQ not found — run npm run layout:hq first");

  const assets = new Set((await prisma.furnitureAsset.findMany({ select: { id: true } })).map((a) => a.id));
  const missing = [...new Set(objects.filter((o) => !assets.has(o.assetId)).map((o) => o.assetId))];
  if (missing.length) throw new Error(`Unknown assets: ${missing.join(", ")} — run scripts/sync-assets.ts first`);

  let floor = await prisma.floor.findFirst({ where: { officeId: office.id, level: 4 }, include: { rooms: true } });
  if (floor && (floor.width < 24 || floor.depth < 16)) throw new Error(`L4 is ${floor.width}×${floor.depth} m; this plan needs at least 24×16`);
  const already = floor?.rooms.some((r) => r.key === "l4-dev-hub");
  if (!already) {
    const clash = (floor?.rooms ?? []).flatMap((o) => rooms.filter((r) => Math.min(r.x1, o.x + o.width / 2) - Math.max(r.x0, o.x - o.width / 2) > 0.05 && Math.min(r.z1, o.z + o.depth / 2) - Math.max(r.z0, o.z - o.depth / 2) > 0.05).map((r) => `${r.name} ↔ ${o.name}`));
    if (clash.length) throw new Error(`New rooms would overlap existing ones (nothing changed): ${clash.join(", ")}`);
  }
  console.log(`${already ? "Layout already present" : `Plan: ${rooms.length} rooms, ${objects.length} objects on ${floor ? `existing L4 (${floor.rooms.length} room(s) kept)` : "a new L4"}`}`);
  if (DRY) {
    for (const g of GROUPS) console.log(`${g.name}: ${g.people.map((p) => `${p.name} (${p.role}, ${p.model})`).join(", ")}`);
    return;
  }

  if (!already) {
    await prisma.$transaction(async (tx) => {
      const f = floor ?? (await tx.floor.create({ data: { officeId: office.id, level: 4, name: "L4", elevation: 3 * 3.6, width: 24, depth: 16 }, include: { rooms: true } }));
      const ids = new Map<string, string>();
      for (const r of rooms) {
        const created = await tx.room.create({
          data: {
            floorId: f.id, key: r.key, name: r.name, kind: r.kind, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, width: r.x1 - r.x0, depth: r.z1 - r.z0,
            floorMaterial: r.floorMaterial, wallMaterial: r.walls ?? "glass", doors: r.doors as unknown as Prisma.InputJsonValue,
          },
        });
        ids.set(r.key, created.id);
      }
      await tx.officeObject.createMany({
        data: objects.map((o) => ({ floorId: f.id, roomId: ids.get(o.room), assetId: o.assetId, x: round(o.x), y: round(o.y), z: round(o.z), rotationY: round(o.rotationY), meta: { key: o.key } })),
      });
      const floors = await tx.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true } });
      const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId: office.id }, orderBy: { version: "desc" }, select: { version: true } });
      await tx.officeLayoutVersion.create({ data: { officeId: office.id, version: (latest?.version ?? 0) + 1, note: "L4: Developers Hub + Design Studio departments", snapshot: JSON.parse(JSON.stringify(floors)), createdById: user.id } });
    });
    console.log("✓ L4 rooms and furniture added (new layout version)");
  }

  const roles = new Map((await prisma.employeeRole.findMany({ where: { companyId } })).map((r) => [r.key, r.id]));
  const deskId = async (key: string) => (await prisma.officeObject.findFirst({ where: { floor: { officeId: office.id }, meta: { path: ["key"], equals: key } }, select: { id: true } }))?.id ?? null;
  const everyone = await prisma.chatGroup.findMany({ where: { companyId, key: { in: ["company", "general"] } }, select: { id: true } });

  for (const g of GROUPS) {
    const memberIds: string[] = [];
    for (const [i, p] of g.people.entries()) {
      const roleId = roles.get(p.role);
      if (!roleId) throw new Error(`Role "${p.role}" missing for this company`);
      let e = await prisma.employee.findFirst({ where: { companyId, name: p.name } });
      if (e) console.log(`= ${p.name} already exists — left unchanged`);
      else {
        const desk = g.desks[i] ? await deskId(g.desks[i]) : null;
        const taken = desk ? await prisma.employee.count({ where: { workstationId: desk } }) : 0;
        const avatar = fs.existsSync(path.join(AVATARS, `${p.model}.webp`)) ? `/avatars/${p.model}.webp` : null;
        e = await prisma.employee.create({
          data: {
            companyId, roleId, name: p.name, personality: p.personality, instructions: p.instructions, accentColor: p.color,
            modelUrl: `/models/characters/${p.model}/${p.model}.glb`, avatarUrl: avatar, workstationId: taken ? null : desk,
            skills: { create: p.skills.map((name) => ({ name })) }, state: { create: {} },
          },
        });
        console.log(`+ ${p.name.padEnd(15)} ${p.role.padEnd(11)} ${p.model.padEnd(25)} desk ${taken ? "(taken — none)" : g.desks[i]}`);
      }
      memberIds.push(e.id);
    }
    const group = await prisma.chatGroup.upsert({ where: { companyId_key: { companyId, key: g.key } }, create: { companyId, key: g.key, name: g.name, description: g.description, kind: "department" }, update: {} });
    for (const gid of [group.id, ...everyone.map((x) => x.id)]) {
      await prisma.chatGroupMember.createMany({ data: memberIds.map((employeeId) => ({ groupId: gid, employeeId })), skipDuplicates: true });
    }
    console.log(`✓ group "${g.name}" (${memberIds.length} members)`);
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;
main().finally(() => prisma.$disconnect());
