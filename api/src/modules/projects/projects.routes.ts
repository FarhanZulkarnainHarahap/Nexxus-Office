import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { notFound } from "../../utils/errors.js";
import { publishEvent } from "../../sockets/events.js";
import { taskInclude } from "../tasks/tasks.service.js";

export const projectsRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(64) });
const statuses = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;

/** Progress is derived from real task completion, never stored or invented. */
async function withProgress<T extends { id: string }>(projects: T[]) {
  if (!projects.length) return [];
  const counts = await prisma.task.groupBy({ by: ["projectId", "status"], where: { projectId: { in: projects.map((p) => p.id) } }, _count: true });
  return projects.map((p) => {
    const rows = counts.filter((c) => c.projectId === p.id);
    const total = rows.reduce((n, r) => n + r._count, 0);
    const done = rows.filter((r) => r.status === "COMPLETED").reduce((n, r) => n + r._count, 0);
    return { ...p, taskCount: total, completedCount: done, progress: total ? Math.round((done / total) * 100) : 0 };
  });
}

projectsRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  const rows = await prisma.project.findMany({ where: { companyId: cid }, orderBy: { updatedAt: "desc" } });
  res.json({ items: await withProgress(rows) });
});

const createBody = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(10_000).default(""),
  status: z.enum(statuses).default("PLANNING"),
  dueDate: z.iso.datetime().optional(),
});

projectsRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { cid } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;
  const p = await prisma.project.create({ data: { ...b, dueDate: b.dueDate ? new Date(b.dueDate) : undefined, companyId: cid } });
  const [withP] = await withProgress([p]);
  await publishEvent(cid, "project:updated", withP);
  res.status(201).json(withP);
});

async function owned(cid: string, id: string) {
  const p = await prisma.project.findFirst({ where: { id, companyId: cid } });
  if (!p) throw notFound("Project");
  return p;
}

projectsRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  const p = await owned(authOf(req).cid, String(req.params.id));
  res.json((await withProgress([p]))[0]);
});

projectsRouter.patch("/:id", validate({ params: idParam, body: createBody.partial() }), async (req, res) => {
  const { cid } = authOf(req);
  await owned(cid, String(req.params.id));
  const b = req.body as Partial<z.infer<typeof createBody>>;
  const p = await prisma.project.update({
    where: { id: String(req.params.id) },
    data: { ...b, dueDate: b.dueDate ? new Date(b.dueDate) : undefined },
  });
  const [withP] = await withProgress([p]);
  await publishEvent(cid, "project:updated", withP);
  res.json(withP);
});

projectsRouter.delete("/:id", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  await owned(cid, String(req.params.id));
  await prisma.project.delete({ where: { id: String(req.params.id) } });
  await prisma.auditLog.create({ data: { userId: sub, action: "project.delete", target: String(req.params.id) } });
  res.status(204).end();
});

projectsRouter.get("/:id/tasks", validate({ params: idParam }), async (req, res) => {
  const p = await owned(authOf(req).cid, String(req.params.id));
  const items = await prisma.task.findMany({ where: { projectId: p.id }, orderBy: { createdAt: "asc" }, include: taskInclude });
  res.json({ items });
});
