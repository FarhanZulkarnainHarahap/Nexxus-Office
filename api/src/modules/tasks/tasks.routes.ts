import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { publishEvent } from "../../sockets/events.js";
import { badRequest } from "../../utils/errors.js";
import { recordActivity } from "../activity/activity.service.js";
import * as svc from "./tasks.service.js";

export const tasksRouter = Router();

const statuses = ["PENDING", "QUEUED", "PLANNING", "RUNNING", "WAITING_INPUT", "WAITING_APPROVAL", "PAUSED", "COMPLETED", "FAILED", "CANCELLED"] as const;
const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const idParam = z.object({ id: z.string().min(1).max(64) });

const listQuery = z.object({
  status: z.enum(statuses).optional(),
  assigneeId: z.string().optional(),
  projectId: z.string().optional(),
  scope: z.enum(["mine", "team"]).default("team"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

tasksRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const q = res.locals.query as z.infer<typeof listQuery>;
  const items = await prisma.task.findMany({
    where: {
      companyId: cid,
      status: q.status,
      assigneeId: q.assigneeId,
      projectId: q.projectId,
      createdById: q.scope === "mine" ? sub : undefined,
    },
    orderBy: [{ updatedAt: "desc" }],
    take: q.limit,
    include: svc.taskInclude,
  });
  res.json({ items });
});

const searchQuery = z.object({
  q: z.string().max(100).optional(),
  status: z.enum(statuses).optional(),
  assigneeId: z.string().optional(),
  projectId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Paginated search for the Tasks page. */
tasksRouter.get("/search", validate({ query: searchQuery }), async (req, res) => {
  const { cid } = authOf(req);
  const q = res.locals.query as z.infer<typeof searchQuery>;
  const where = {
    companyId: cid, status: q.status, assigneeId: q.assigneeId, projectId: q.projectId,
    ...(q.q ? { OR: [{ title: { contains: q.q, mode: "insensitive" as const } }, { description: { contains: q.q, mode: "insensitive" as const } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.task.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: svc.taskInclude }),
    prisma.task.count({ where }),
  ]);
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

const createBody = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20_000).default(""),
  kind: z.enum(["general", "code", "design", "data", "research", "test", "project_plan"]).default("general"),
  scheduledFor: z.iso.datetime().optional(),
  fileIds: z.array(z.string()).max(20).default([]),
  priority: z.enum(priorities).default("MEDIUM"),
  projectId: z.string().optional(),
  assigneeId: z.string().optional(),
  requiresApproval: z.boolean().default(false),
  dependsOn: z.array(z.string()).max(20).default([]),
  idempotencyKey: z.string().max(100).optional(),
  autoStart: z.boolean().default(false),
});

tasksRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;

  if (b.idempotencyKey) {
    const existing = await prisma.task.findUnique({ where: { idempotencyKey: b.idempotencyKey }, include: svc.taskInclude });
    if (existing && existing.companyId === cid) return void res.status(200).json(existing);
  }
  // Resource-level authorisation: referenced records must belong to the caller's company.
  if (b.assigneeId && !(await prisma.employee.count({ where: { id: b.assigneeId, companyId: cid } }))) throw badRequest("Unknown assignee");
  if (b.projectId && !(await prisma.project.count({ where: { id: b.projectId, companyId: cid } }))) throw badRequest("Unknown project");
  if (b.dependsOn.length && (await prisma.task.count({ where: { id: { in: b.dependsOn }, companyId: cid } })) !== b.dependsOn.length)
    throw badRequest("Unknown dependency");

  const task = await prisma.task.create({
    data: {
      companyId: cid,
      createdById: sub,
      title: b.title,
      description: b.description,
      kind: b.kind,
      priority: b.priority,
      projectId: b.projectId,
      assigneeId: b.assigneeId,
      requiresApproval: b.requiresApproval,
      idempotencyKey: b.idempotencyKey,
      dependsOn: { create: b.dependsOn.map((dependsOnId) => ({ dependsOnId })) },
      scheduledFor: b.scheduledFor ? new Date(b.scheduledFor) : undefined,
    },
    include: svc.taskInclude,
  });
  if (b.fileIds.length) await prisma.fileObject.updateMany({ where: { id: { in: b.fileIds }, companyId: cid }, data: { taskId: task.id } });
  await publishEvent(cid, "task:created", task);
  await recordActivity({ companyId: cid, kind: "task.created", message: `New task “${task.title}”${task.assignee ? ` assigned to ${task.assignee.name}` : ""}`, employeeId: task.assigneeId, taskId: task.id });
  const result = b.autoStart && task.assigneeId ? await svc.startTask(cid, task.id) : task;
  res.status(201).json(result);
});

tasksRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  res.json(await svc.getTaskOrThrow(authOf(req).cid, String(req.params.id)));
});

tasksRouter.get("/:id/operations", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  const task = await svc.getTaskOrThrow(cid, String(req.params.id));
  const items = await prisma.executionOperation.findMany({
    where: { companyId: cid, taskId: task.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, key: true, kind: true, status: true, effect: true, attempt: true, maxAttempts: true, error: true, completedAt: true, updatedAt: true, dependencies: { select: { dependsOnId: true } } },
  });
  res.json({ items });
});

const patchBody = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(20_000).optional(),
  priority: z.enum(priorities).optional(),
  assigneeId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  requiresApproval: z.boolean().optional(),
});

tasksRouter.patch("/:id", validate({ params: idParam, body: patchBody }), async (req, res) => {
  const { cid } = authOf(req);
  const id = String(req.params.id);
  await svc.getTaskOrThrow(cid, id);
  const b = req.body as z.infer<typeof patchBody>;
  if (b.assigneeId && !(await prisma.employee.count({ where: { id: b.assigneeId, companyId: cid } }))) throw badRequest("Unknown assignee");
  if (b.projectId && !(await prisma.project.count({ where: { id: b.projectId, companyId: cid } }))) throw badRequest("Unknown project");
  const task = await prisma.task.update({ where: { id }, data: b, include: svc.taskInclude });
  await publishEvent(cid, "task:updated", task);
  res.json(task);
});

tasksRouter.post("/:id/start", validate({ params: idParam }), async (req, res) => {
  res.json(await svc.startTask(authOf(req).cid, String(req.params.id), "start"));
});
tasksRouter.post("/:id/resume", validate({ params: idParam }), async (req, res) => {
  res.json(await svc.startTask(authOf(req).cid, String(req.params.id), "resume"));
});
tasksRouter.post("/:id/pause", validate({ params: idParam }), async (req, res) => {
  res.json(await svc.pauseTask(authOf(req).cid, String(req.params.id)));
});
tasksRouter.post("/:id/cancel", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  res.json(await svc.cancelTask(cid, String(req.params.id), sub));
});

const approveBody = z.object({ approved: z.boolean().default(true), note: z.string().max(2000).optional() });
tasksRouter.post("/:id/approve", validate({ params: idParam, body: approveBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const b = req.body as z.infer<typeof approveBody>;
  res.json(await svc.approveTask(cid, String(req.params.id), sub, b.approved, b.note));
});

const inputBody = z.object({ answer: z.string().trim().min(1).max(8000) });
tasksRouter.post("/:id/input", validate({ params: idParam, body: inputBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  res.json(await svc.provideInput(cid, String(req.params.id), sub, req.body.answer));
});

const interactionParam = idParam.extend({ interactionId: z.string().min(1).max(64) });
const interactionValues = z.object({ values: z.record(z.string(), z.unknown()), version: z.number().int().positive() }).strict();
tasksRouter.get("/:id/interactions", validate({ params: idParam }), async (req, res) => {
  res.json({ items: await svc.listInteractions(authOf(req).cid, String(req.params.id)) });
});
tasksRouter.put("/:id/interactions/:interactionId/draft", validate({ params: interactionParam, body: interactionValues }), async (req, res) => {
  const { cid } = authOf(req);
  res.json(await svc.saveInteractionDraft(cid, String(req.params.id), String(req.params.interactionId), req.body.values, req.body.version));
});
tasksRouter.post("/:id/interactions/:interactionId/submit", validate({ params: interactionParam, body: interactionValues }), async (req, res) => {
  const { cid, sub } = authOf(req);
  res.json(await svc.submitInteraction(cid, String(req.params.id), String(req.params.interactionId), sub, req.body.values, req.body.version));
});
tasksRouter.post("/:id/interactions/:interactionId/cancel", validate({ params: interactionParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  res.json(await svc.cancelInteraction(cid, String(req.params.id), String(req.params.interactionId), sub));
});

tasksRouter.get("/:id/subtasks", validate({ params: idParam }), async (req, res) => {
  const task = await svc.getTaskOrThrow(authOf(req).cid, String(req.params.id));
  const items = await prisma.task.findMany({ where: { parentId: task.id }, orderBy: { createdAt: "asc" }, include: { ...svc.taskInclude, dependsOn: { select: { dependsOnId: true } } } });
  res.json({ items });
});

tasksRouter.get("/:id/communications", validate({ params: idParam }), async (req, res) => {
  const task = await svc.getTaskOrThrow(authOf(req).cid, String(req.params.id));
  const ids = [task.id, ...(await prisma.task.findMany({ where: { parentId: task.id }, select: { id: true } })).map((t) => t.id)];
  const items = await prisma.agentCommunication.findMany({ where: { taskId: { in: ids } }, orderBy: { createdAt: "asc" }, include: { from: { select: { name: true, accentColor: true } }, to: { select: { name: true, accentColor: true } } } });
  res.json({ items });
});

tasksRouter.get("/:id/logs", validate({ params: idParam }), async (req, res) => {
  const task = await svc.getTaskOrThrow(authOf(req).cid, String(req.params.id));
  const items = await prisma.taskLog.findMany({ where: { taskId: task.id }, orderBy: { createdAt: "asc" }, take: 500 });
  res.json({ items });
});

tasksRouter.get("/:id/deliverables", validate({ params: idParam }), async (req, res) => {
  const task = await svc.getTaskOrThrow(authOf(req).cid, String(req.params.id));
  const items = await prisma.fileObject.findMany({ where: { taskId: task.id, kind: "deliverable" }, orderBy: { createdAt: "asc" } });
  res.json({ items: items.map((i) => ({ ...i, storageKey: undefined })) });
});
