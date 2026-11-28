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
  const items = await prisma.message.findMany({ where: { conversationId: c.id }, orderBy: { createdAt: "asc" }, take: 200 });
  res.json({ items });
});

const messageBody = z.object({ content: z.string().trim().min(1).max(8000) });
/** Stores the user message and queues the employee's reply; the reply streams over Socket.IO. */
conversationsRouter.post("/:id/messages", validate({ params: idParam, body: messageBody }), async (req, res) => {
  const { sub, cid } = authOf(req);
  const c = await owned(sub, String(req.params.id));
  const msg = await prisma.message.create({ data: { conversationId: c.id, role: "user", content: req.body.content } });
  await prisma.conversation.update({ where: { id: c.id }, data: { updatedAt: new Date() } });
  await publishEvent(cid, "chat:message", msg, sub);
  await enqueueChat({ messageId: msg.id, conversationId: c.id, userId: sub, companyId: cid });
  res.status(202).json(msg);
});
