import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, notFound } from "../../utils/errors.js";

export const employeesRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(64) });

const include = {
  role: { select: { id: true, key: true, title: true } },
  state: true,
  skills: { select: { name: true, level: true } },
} satisfies Prisma.EmployeeInclude;

async function withCurrentTask<T extends { state: { currentTaskId: string | null } | null }>(rows: T[]) {
  const ids = rows.map((r) => r.state?.currentTaskId).filter((x): x is string => Boolean(x));
  const tasks = ids.length ? await prisma.task.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, status: true } }) : [];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return rows.map((r) => ({ ...r, currentTask: r.state?.currentTaskId ? (byId.get(r.state.currentTaskId) ?? null) : null }));
}

async function findOwned(cid: string, id: string) {
  const e = await prisma.employee.findFirst({ where: { id, companyId: cid }, include });
  if (!e) throw notFound("Employee");
  return e;
}

employeesRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  const rows = await prisma.employee.findMany({ where: { companyId: cid, isActive: true }, include, orderBy: { createdAt: "asc" } });
  res.json({ items: await withCurrentTask(rows) });
});

/** Roles available when hiring (company-scoped). */
employeesRouter.get("/roles", async (req, res) => {
  const { cid } = authOf(req);
  const items = await prisma.employeeRole.findMany({ where: { companyId: cid }, select: { id: true, key: true, title: true, description: true }, orderBy: { title: "asc" } });
  res.json({ items });
});

/** Character models are static files under /models/characters/<slug>/<slug>.glb|vrm (see characters.json). */
const modelUrl = z.string().regex(/^\/models\/characters\/[a-z0-9-]+\/[a-z0-9-]+\.(glb|vrm)$/, "Unknown character model");
const DESK_ASSETS = ["desk-standard", "desk-standing", "desk-executive"];

/** Desks in the company's offices that no active employee uses as a workstation (lowest floor first). */
export async function freeDesks(cid: string) {
  const [desks, used] = await Promise.all([
    prisma.officeObject.findMany({
      where: { assetId: { in: DESK_ASSETS }, floor: { office: { companyId: cid } } },
      select: { id: true, x: true, z: true, floor: { select: { level: true } } },
    }),
    prisma.employee.findMany({ where: { companyId: cid, isActive: true, workstationId: { not: null } }, select: { workstationId: true } }),
  ]);
  const taken = new Set(used.map((u) => u.workstationId));
  return desks.filter((d) => !taken.has(d.id)).sort((a, b) => a.floor.level - b.floor.level || a.x - b.x || a.z - b.z);
}

async function resolveWorkstation(cid: string, want: string | undefined) {
  if (!want) return null;
  const free = await freeDesks(cid);
  if (want === "auto") return free[0]?.id ?? null;
  if (!free.some((d) => d.id === want)) throw badRequest("That desk does not exist or is already assigned");
  return want;
}

employeesRouter.get("/free-desks", async (req, res) => {
  const { cid } = authOf(req);
  res.json({ items: await freeDesks(cid) });
});

const createBody = z.object({
  name: z.string().trim().min(1).max(80),
  roleId: z.string(),
  personality: z.string().max(2000).default(""),
  instructions: z.string().max(10_000).default(""),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#8B5CF6"),
  model: z.string().max(120).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  modelUrl: modelUrl.optional(),
  /** A free desk id, or "auto" for the first free desk; omitted = no workstation yet. */
  workstation: z.union([z.literal("auto"), z.string().min(1).max(64)]).optional(),
});

employeesRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { cid } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;
  if (!(await prisma.employeeRole.count({ where: { id: b.roleId, companyId: cid } }))) throw badRequest("Unknown role");
  const workstationId = await resolveWorkstation(cid, b.workstation);
  const e = await prisma.employee.create({
    data: {
      companyId: cid,
      name: b.name,
      roleId: b.roleId,
      personality: b.personality,
      instructions: b.instructions,
      accentColor: b.accentColor,
      model: b.model,
      modelUrl: b.modelUrl,
      workstationId,
      skills: { create: b.skills.map((name) => ({ name })) },
      state: { create: {} },
    },
    include,
  });
  res.status(201).json(e);
});

employeesRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  const e = await findOwned(authOf(req).cid, String(req.params.id));
  res.json((await withCurrentTask([e]))[0]);
});

const patchBody = createBody.omit({ skills: true, roleId: true, workstation: true }).partial().extend({ isActive: z.boolean().optional() });
employeesRouter.patch("/:id", validate({ params: idParam, body: patchBody }), async (req, res) => {
  const { cid } = authOf(req);
  await findOwned(cid, String(req.params.id));
  const e = await prisma.employee.update({ where: { id: String(req.params.id) }, data: req.body, include });
  res.json(e);
});

employeesRouter.delete("/:id", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  await findOwned(cid, String(req.params.id));
  // Soft-delete keeps work history and deliverables intact.
  await prisma.employee.update({ where: { id: String(req.params.id) }, data: { isActive: false } });
  await prisma.auditLog.create({ data: { userId: sub, action: "employee.deactivate", target: String(req.params.id) } });
  res.status(204).end();
});

employeesRouter.get("/:id/activity", validate({ params: idParam }), async (req, res) => {
  const e = await findOwned(authOf(req).cid, String(req.params.id));
  const items = await prisma.activityLog.findMany({ where: { employeeId: e.id }, orderBy: { createdAt: "desc" }, take: 50 });
  res.json({ items });
});

employeesRouter.get("/:id/tasks", validate({ params: idParam }), async (req, res) => {
  const e = await findOwned(authOf(req).cid, String(req.params.id));
  const items = await prisma.task.findMany({ where: { assigneeId: e.id }, orderBy: { updatedAt: "desc" }, take: 50 });
  res.json({ items });
});

employeesRouter.get("/:id/memory", validate({ params: idParam }), async (req, res) => {
  const e = await findOwned(authOf(req).cid, String(req.params.id));
  const items = await prisma.employeeMemory.findMany({ where: { employeeId: e.id }, orderBy: { createdAt: "desc" }, take: 100 });
  res.json({ items });
});
