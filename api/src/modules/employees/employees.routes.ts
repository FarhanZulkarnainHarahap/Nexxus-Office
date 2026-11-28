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

const createBody = z.object({
  name: z.string().trim().min(1).max(80),
  roleId: z.string(),
  personality: z.string().max(2000).default(""),
  instructions: z.string().max(10_000).default(""),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#8B5CF6"),
  model: z.string().max(120).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
});

employeesRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { cid } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;
  if (!(await prisma.employeeRole.count({ where: { id: b.roleId, companyId: cid } }))) throw badRequest("Unknown role");
  const e = await prisma.employee.create({
    data: {
      companyId: cid,
      name: b.name,
      roleId: b.roleId,
      personality: b.personality,
      instructions: b.instructions,
      accentColor: b.accentColor,
      model: b.model,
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

const patchBody = createBody.omit({ skills: true, roleId: true }).partial().extend({ isActive: z.boolean().optional() });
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
