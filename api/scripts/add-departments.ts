/**
 * Adds three departments on a new L4: **Developers** ("Ship code faster, from scaffold to QA"),
 * **Design** ("UI that never looks templated") and **Social & Content** ("Feed the algorithm on
 * autopilot"), six AI employees each, on a new L4 of "Nexxus HQ" (28 × 18 m, same grid as L1–L3 from
 * scripts/create-hq.ts): the three studios, Sprint Room, Team Pantry, Creator Lounge and the
 * Elevator & Stairs core stacked above the one below (the L3 core gets the staircase up).
 *
 * Office: --office "<name>", else "Nexxus HQ", else the company's only office. Company: the only
 * company in the database, else the one of SEED_USER_EMAIL (dev@nexxus.local).
 *
 * ADDITIVE + IDEMPOTENT:
 *   • creates L4 with L3's footprint, one storey up (or uses an existing empty-enough L4);
 *     existing rooms/objects on that floor are never moved or deleted; aborts if a new room
 *     would overlap one,
 *   • rooms/furniture are added once (keyed "l4-developers" …) and recorded as a new layout version
 *     (roll back from Company → Layout history),
 *   • employees are matched by name and never duplicated; groups are upserted by key. An existing
 *     employee whose desk is in ANOTHER office (or who has none) is moved to their new desk here —
 *     that is the only change made to existing rows.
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
type RoomDef = { key: string; name: string; kind: string; x0: number; x1: number; z0: number; z1: number; floorMaterial: string; walls?: string; doors: Door[] };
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

// ═══════════════ L4 plan ═══════════════
// Same 28 × 18 m grid as Nexxus HQ L1–L3 (scripts/create-hq.ts): a 6.5 m north row and a 9.5 m south
// row either side of a 2 m corridor, the Elevator & Stairs core stacked at x 4…8 like every floor
// below, glass partitions (solid for the core) and the same workstation recipe and GLB catalog.
const W = 28, D = 18;
const devDesks: string[] = [];
const designDesks: string[] = [];
const socialDesks: string[] = [];

/** Desk (user on +z at rot 0), screen(s) on top, chair; optional desk clutter — as in create-hq. */
function workstation(put: ReturnType<typeof room>["put"], lx: number, lz: number, rot: number, key: string, opts: { setup?: string; extras?: boolean } = {}) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = (dx: number, dz: number): [number, number] => [lx + dx * c + dz * s, lz - dx * s + dz * c];
  put("desk-standard", lx, lz, rot, 0, key);
  put(opts.setup ?? "computer-setup", ...local(0, -0.1), rot, 0.75);
  put("chair-office", ...local(0, 0.72), rot + PI);
  if (opts.extras) {
    put("plant-succulent", ...local(-0.62, -0.18), rot, 0.75);
    put("notepads", ...local(0.55, 0.12), rot + 0.3, 0.75);
  }
  return key;
}
/** Two rows of three desks, chairs back to back across a 1.5 m+ aisle. */
function sixDesks(put: ReturnType<typeof room>["put"], prefix: string, into: string[], x0: number, zA: number, zB: number, setups: string[]) {
  for (let i = 0; i < 3; i++) into.push(workstation(put, x0 + i * 2.2, zA, 0, `${prefix}-${i + 1}`, { setup: setups[i % setups.length], extras: i === 1 }));
  for (let i = 0; i < 3; i++) into.push(workstation(put, x0 + i * 2.2, zB, PI, `${prefix}-${i + 4}`, { setup: setups[(i + 1) % setups.length], extras: i === 2 }));
}
const pendant = (put: ReturnType<typeof room>["put"], lx: number, lz: number) => put("lamp-pendant", lx, lz, 0, 1.86);

// ── north row (z −9 … −2.5) ──
{
  const { put, hw, hd } = room({ key: "l4-developers", name: "Developers Hub", kind: "programmer", x0: -14, x1: -2, z0: -9, z1: -2.5, floorMaterial: "wood-oak", doors: [{ edge: "south", at: 3.5, width: 1.2 }] });
  sixDesks(put, "l4-dev-desk", devDesks, -4.2, -1.35, 1.55, ["computer-triple", "computer-dual"]);
  put("desk-standing", hw - 0.95, -1.2, -PI / 2);
  put("computer-setup", hw - 0.85, -1.2, -PI / 2, 1.05);
  put("whiteboard", -1.0, -hd + 0.14, 0, 0.85);
  put("bookshelf", -hw + 0.25, 0.3, PI / 2);
  put("server-rack", hw - 0.5, -hd + 0.45, 0);
  put("plant-floor-large", -hw + 0.5, -hd + 0.5);
  put("headphones", -4.0, -1.0, 0.4, 0.75);
  pendant(put, -3.1, 0.1);
  pendant(put, 0.2, 0.1);
}
{
  const { put, hd } = room({ key: "l4-sprint", name: "Sprint Room", kind: "meeting", x0: -2, x1: 4, z0: -9, z1: -2.5, floorMaterial: "carpet", doors: [{ edge: "south", at: -2, width: 1.1 }] });
  put("table-meeting", 0, 0.15);
  for (const x of [-1.1, 0, 1.1]) {
    put("chair-conference", x, 0.15 - 0.9, 0);
    put("chair-conference", x, 0.15 + 0.9, PI);
  }
  put("display-presentation", 0, -hd + 0.15, 0, 0.75);
  put("whiteboard", 2.86, -0.4, -PI / 2, 0.85);
  put("plant-floor-medium", 2.5, 2.6);
  pendant(put, -0.85, 0.15);
  pendant(put, 0.85, 0.15);
}
{
  const { put, hd } = room({ key: "l4-core", name: "Elevator & Stairs", kind: "core", x0: 4, x1: 8, z0: -9, z1: -2.5, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "south", at: -0.8, width: 1.6 }] });
  put("elevator", -0.8, -hd + 0.28, 0); // top floor: the stairs from L3 end here (added to L3's core below)
  put("plant-floor-medium", 1.53, -hd + 0.47);
  put("clock-wall", -1.91, -0.04, PI / 2, 2.1);
}
{
  const { put, hw, hd } = room({ key: "l4-pantry", name: "Team Pantry", kind: "pantry", x0: 8, x1: 14, z0: -9, z1: -2.5, floorMaterial: "tile-terrazzo", doors: [{ edge: "south", at: -1.5, width: 1.4 }] });
  put("counter-kitchen", 0.4, -hd + 0.4, 0);
  put("kitchen-upper", 0.4, -hd + 0.18, 0, 1.5);
  put("coffee-machine", -0.3, -hd + 0.45, 0, 0.92);
  put("microwave", 1.0, -hd + 0.4, 0, 0.92);
  put("refrigerator", hw - 0.45, -hd + 0.42, 0);
  put("water-dispenser", -hw + 0.3, -hd + 0.4, 0);
  for (let i = 0; i < 3; i++) put("bar-stool", -0.35 + i * 0.75, -hd + 1.2, PI);
  put("table-dining-round", 0.9, 1.5);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + PI / 4;
    put("chair-dining", 0.9 + 0.95 * Math.sin(a), 1.5 + 0.95 * Math.cos(a), a + PI);
  }
  put("plant-floor-large", hw - 0.5, hd - 0.5);
  pendant(put, 0.9, 1.5);
}
// ── south row (z −0.5 … 9) ──
{
  const { put, hw, hd } = room({ key: "l4-design", name: "Design Studio", kind: "design", x0: -14, x1: -5, z0: -0.5, z1: 9, floorMaterial: "parquet", doors: [{ edge: "north", at: 2.6, width: 1.2 }] });
  sixDesks(put, "l4-design-desk", designDesks, -2.2, -2.75, 0.45, ["computer-triple", "computer-dual"]);
  put("table-meeting", -0.6, 3.0, 0);
  for (const x of [-1.6, -0.6, 0.4]) put("chair-visitor", x, 3.9, PI);
  put("whiteboard", hw - 0.14, 2.4, -PI / 2, 0.85);
  put("shelves-display", -hw + 0.4, 2.6, PI / 2);
  put("lamp-floor-arc", hw - 0.7, 4.2, -PI / 2);
  put("plant-floor-large", -hw + 0.5, hd - 0.5);
  put("art-abstract-1", -hw + 0.06, -0.6, PI / 2, 1.15);
  pendant(put, -0.6, 3.0);
}
{
  const { put, hw, hd } = room({ key: "l4-social", name: "Social & Content Studio", kind: "office", x0: -5, x1: 4, z0: -0.5, z1: 9, floorMaterial: "wood-walnut", doors: [{ edge: "north", at: 0, width: 1.6 }] });
  sixDesks(put, "l4-social-desk", socialDesks, -2.2, -2.75, 0.45, ["computer-dual", "laptop-modern"]);
  put("rug-lounge", -1.6, 3.2, 0);
  put("sofa-modern", -1.6, 4.1, PI);
  put("armchair-modern", -3.5, 3.0, PI / 2);
  put("table-coffee-round", -1.6, 2.95);
  put("phone-booth", 3.0, 3.6, -PI / 2);
  put("whiteboard", hw - 0.14, 1.4, -PI / 2, 0.85);
  put("frame-picture-1", -hw + 0.06, 0.2, PI / 2, 1.3);
  put("plant-floor-large", -hw + 0.5, -hd + 0.5);
  put("lamp-floor-arc", 0.6, 4.25, PI);
  pendant(put, 0, -1.15);
}
{
  const { put, hw, hd } = room({ key: "l4-lounge", name: "Creator Lounge", kind: "lounge", x0: 4, x1: 14, z0: -0.5, z1: 9, floorMaterial: "carpet", doors: [{ edge: "north", at: -2.5, width: 2.0 }] });
  put("rug-lounge", 0.5, 0.9, 0);
  put("sofa-lounge", 0.5, 2.15, PI);
  put("armchair-midcentury", -1.5, 0.6, PI / 2);
  put("armchair-midcentury", 2.5, 0.6, -PI / 2);
  put("table-coffee-modern", 0.5, 0.75);
  for (const [x, r] of [[-3.0, 0.4], [-1.8, -0.3], [3.4, 2.6]] as const) put("bean-bag", x, 3.6, r);
  put("shelves-display", 2.5, -hd + 0.4, 0);
  put("lamp-floor-arc", hw - 0.8, 3.6, -PI / 2);
  put("planter-tree", hw - 0.6, -hd + 0.7);
  put("plant-floor-large", -hw + 0.5, hd - 0.5);
  put("art-abstract-2", hw - 0.06, 0.6, -PI / 2, 1.25);
  pendant(put, 0.5, 0.9);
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

const NO_PUBLISH = "You cannot post, schedule or send anything (no social accounts, email service or video tools are connected): deliver drafts as documents the user publishes themselves.";
const social: Hire[] = [
  {
    name: "Rina Maharani", role: "researcher", model: "executive-assistant", color: "#E1306C", personality: "Platform-native; writes in each network's voice.", skills: ["Social posts", "Instagram", "TikTok", "X", "YouTube"],
    instructions: `social: turn one idea into ready-to-post drafts for every platform (Instagram, TikTok, X, YouTube, LinkedIn) with captions, hooks, hashtags and length limits respected. ${NO_PUBLISH} ${NO_NET}`,
  },
  {
    name: "Andi Saputra", role: "researcher", model: "polo-man", color: "#0EA5E9", personality: "Sharp editor; every word earns its place.", skills: ["Copywriting", "Landing pages", "Headlines", "Tone of voice"],
    instructions: `copywriting: rewrite any page or message for clarity and conversion — headline options, body, calls to action — and explain the changes. ${NO_PUBLISH} ${NO_NET}`,
  },
  {
    name: "Maya Anggraini", role: "project-manager", model: "project-manager", color: "#8B5CF6", personality: "Big-picture planner; maps topics before writing.", skills: ["Content strategy", "Topic maps", "Editorial calendar", "Audience research"],
    instructions: `content-strategy: plan the topic map, audiences, pillars and an editorial calendar, and hand pieces to the right teammate. ${NO_PUBLISH} ${NO_NET}`,
  },
  {
    name: "Bayu Firmansyah", role: "designer", model: "hoodie-man", color: "#EF4444", personality: "Storyteller with a director's eye.", skills: ["Video scripts", "Storyboards", "Shot lists", "Short-form video"],
    instructions: `video: write video scripts, shot lists and storyboard wireframes (scenes, timing, on-screen text). This office can't record or edit video — say so and deliver the plan for the user's editor. ${NO_NET}`,
  },
  {
    name: "Intan Permata", role: "researcher", model: "sweater-woman", color: "#F59E0B", personality: "Thorough and structured; builds authority pages.", skills: ["Pillar content", "SEO outlines", "Long-form articles", "Internal linking"],
    instructions: `pillar-content: write hub-and-cluster content — a long pillar page plus cluster article outlines with internal links — from the material you are given. ${NO_PUBLISH} ${NO_NET}`,
  },
  {
    name: "Galih Ramadhan", role: "admin", model: "data-entry", color: "#10B981", personality: "Lifecycle thinker; every email has a job.", skills: ["Email sequences", "Onboarding flows", "Newsletters", "Segmentation"],
    instructions: `email-sequences: design lifecycle email flows (welcome, onboarding, win-back) — triggers, timing, subject lines and full copy for each email. ${NO_PUBLISH} ${NO_NET}`,
  },
];

const GROUPS = [
  { key: "dept-developers", name: "Developers", description: "Ship code faster, from scaffold to QA", people: developers, desks: devDesks },
  { key: "dept-design", name: "Design", description: "UI that never looks templated", people: designers, desks: designDesks },
  { key: "dept-social", name: "Social & Content", description: "Feed the algorithm on autopilot", people: social, desks: socialDesks },
];

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

// ═══════════════ apply ═══════════════
async function main() {
  const companies = await prisma.company.findMany({ select: { id: true, name: true } });
  const companyId = companies.length === 1
    ? companies[0]!.id
    : (await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } })).companyId;
  const user = await prisma.user.findFirstOrThrow({ where: { companyId, role: "OWNER" }, orderBy: { createdAt: "asc" } });
  const offices = await prisma.office.findMany({ where: { companyId } });
  const wanted = arg("office");
  const office = wanted ? offices.find((o) => o.name === wanted) : offices.find((o) => o.name === "Nexxus HQ") ?? (offices.length === 1 ? offices[0] : undefined);
  if (!office) throw new Error(`Office not found (${wanted ?? "Nexxus HQ / only office"}); offices: ${offices.map((o) => o.name).join(", ") || "none"}`);
  console.log(`Company ${companies.find((c) => c.id === companyId)?.name ?? companyId}, office "${office.name}"`);

  const assets = new Set((await prisma.furnitureAsset.findMany({ select: { id: true } })).map((a) => a.id));
  const missing = [...new Set(objects.filter((o) => !assets.has(o.assetId)).map((o) => o.assetId))];
  if (missing.length) throw new Error(`Unknown assets: ${missing.join(", ")} — run scripts/sync-assets.ts first`);

  const floor = await prisma.floor.findFirst({ where: { officeId: office.id, level: 4 }, include: { rooms: true } });
  const below = await prisma.floor.findFirst({ where: { officeId: office.id, level: { lt: 4 } }, orderBy: { level: "desc" } });
  const size = floor ?? below ?? { width: 24, depth: 16 };
  if (size.width < W || size.depth < D) throw new Error(`Floor is ${size.width}×${size.depth} m; this plan needs ${W}×${D} (Nexxus HQ grid)`);
  // "l4-dev-hub" = the earlier two-department plan (local dev HQ): keep it, add only people/groups.
  const legacy = floor?.rooms.some((r) => r.key === "l4-dev-hub");
  if (legacy) socialDesks.length = 0;
  const already = legacy || floor?.rooms.some((r) => r.key === "l4-developers");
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
      const f = floor ?? (await tx.floor.create({ data: { officeId: office.id, level: 4, name: "L4", elevation: below ? below.elevation + 3.6 : 3 * 3.6, width: size.width, depth: size.depth }, include: { rooms: true } }));
      // stairs up to the new floor: the top floor's core had only the elevator
      const stair = await tx.officeObject.findFirst({ where: { floor: { officeId: office.id }, assetId: "staircase" }, orderBy: { floor: { level: "desc" } } });
      const belowCore = below && (await tx.room.findFirst({ where: { floorId: below.id, kind: "core" }, include: { objects: { select: { assetId: true } } } }));
      if (stair && belowCore && !belowCore.objects.some((o) => o.assetId === "staircase")) {
        await tx.officeObject.create({ data: { floorId: below!.id, roomId: belowCore.id, assetId: "staircase", x: stair.x, y: 0, z: stair.z, rotationY: stair.rotationY, meta: { key: `l${below!.level}-staircase-up` } } });
        console.log(`✓ staircase added to the L${below!.level} core (up to L4)`);
      }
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
      await tx.officeLayoutVersion.create({ data: { officeId: office.id, version: (latest?.version ?? 0) + 1, note: "L4: Developers, Design and Social & Content departments + Sprint Room", snapshot: JSON.parse(JSON.stringify(floors)), createdById: user.id } });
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
      if (e) {
        const desk = g.desks[i] ? await deskId(g.desks[i]) : null;
        const here = e.workstationId ? await prisma.officeObject.count({ where: { id: e.workstationId, floor: { officeId: office.id } } }) : 0;
        if (desk && !here && !(await prisma.employee.count({ where: { workstationId: desk } }))) {
          await prisma.employee.update({ where: { id: e.id }, data: { workstationId: desk } });
          console.log(`→ ${p.name.padEnd(15)} moved to ${g.desks[i]}`);
        } else console.log(`= ${p.name} already exists — left unchanged`);
      } else {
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
