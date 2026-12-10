import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { enqueueChat } from "../../queues/index.js";
import { publishEvent } from "../../sockets/events.js";

export const conversationsRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(64) });
const attachmentSelect = { id: true, name: true, mimeType: true, sizeBytes: true, kind: true, version: true, validationStatus: true, employeeId: true, projectId: true, taskId: true, createdAt: true } as const;

conversationsRouter.get("/", async (req, res) => {
  const { sub } = authOf(req);
  const items = await prisma.conversation.findMany({ where: { userId: sub }, orderBy: { updatedAt: "desc" }, take: 50 });
  res.json({ items });
});

const createBody = z.object({ employeeId: z.string(), title: z.string().trim().max(120).optional() });
conversationsRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { sub, cid } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;
  const employee = await prisma.employee.findFirst({ where: { id: b.employeeId, companyId: cid } });
  if (!employee) throw badRequest("Unknown employee");
  const c = await prisma.conversation.create({
    data: { userId: sub, companyId: cid, employeeId: employee.id, title: b.title ?? `Chat with ${employee.name}` },
  });
  res.status(201).json(c);
});

async function owned(userId: string, id: string) {
  const c = await prisma.conversation.findFirst({ where: { id, userId } });
  if (!c) throw notFound("Conversation");
  return c;
}

conversationsRouter.get("/:id/messages", validate({ params: idParam }), async (req, res) => {
  const c = await owned(authOf(req).sub, String(req.params.id));
  const items = await prisma.message.findMany({ where: { conversationId: c.id }, orderBy: { createdAt: "asc" }, take: 200, include: { replyTo: { select: { id: true, content: true, role: true } }, attachments: { include: { file: { select: attachmentSelect } } } } });
  const taskIds = [...new Set(items.map(item => item.taskId).filter((id): id is string => Boolean(id)))];
  const interactions = taskIds.length ? await prisma.interactionRequest.findMany({ where: { companyId: c.companyId, taskId: { in: taskIds }, status: { in: ["PENDING", "DRAFT"] } }, orderBy: { createdAt: "desc" } }) : [];
  const byTask = new Map(interactions.map(interaction => [interaction.taskId, interaction]));
  res.json({ items: items.map(item => ({ ...item, interaction: item.taskId ? byTask.get(item.taskId) ?? null : null })) });
});

const messageBody = z.object({ content: z.string().trim().max(8000).default(""), fileIds: z.array(z.string().min(1).max(64)).max(10).default([]), replyToId: z.string().min(1).max(64).optional() }).refine(value => value.content.length > 0 || value.fileIds.length > 0, "Message or attachment required");
/** Stores the user message and queues the employee's reply; the reply streams over Socket.IO. */
conversationsRouter.post("/:id/messages", validate({ params: idParam, body: messageBody }), async (req, res) => {
  const { sub, cid } = authOf(req);
  const c = await owned(sub, String(req.params.id));
  const b = req.body as z.infer<typeof messageBody>;
  const files = b.fileIds.length ? await prisma.fileObject.findMany({ where: { id: { in: b.fileIds }, companyId: cid }, select: { id: true } }) : [];
  if (files.length !== new Set(b.fileIds).size) throw badRequest("Unknown or unauthorized attachment");
  if (b.replyToId && !(await prisma.message.count({ where: { id: b.replyToId, conversationId: c.id } }))) throw badRequest("Unknown reply target");
  const msg = await prisma.message.create({ data: { conversationId: c.id, role: "user", content: b.content, replyToId: b.replyToId, attachments: { create: files.map(file => ({ fileId: file.id })) } }, include: { replyTo: { select: { id: true, content: true, role: true } }, attachments: { include: { file: { select: attachmentSelect } } } } });
  await prisma.conversation.update({ where: { id: c.id }, data: { updatedAt: new Date() } });
  await publishEvent(cid, "chat:message", msg, sub);
  await enqueueChat({ messageId: msg.id, conversationId: c.id, userId: sub, companyId: cid });
  res.status(202).json(msg);
});
