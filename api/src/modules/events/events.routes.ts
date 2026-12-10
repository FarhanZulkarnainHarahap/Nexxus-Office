import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

export const eventsRouter = Router();
const query = z.object({ after: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(200).default(100), taskId: z.string().optional() });

/** Reconnect-safe, tenant-scoped ordered replay. `after` is the last received sequence. */
eventsRouter.get("/replay", validate({ query }), async (req, res) => {
  const { cid } = authOf(req);
  const q = res.locals.query as z.infer<typeof query>;
  const where = { companyId: cid, taskId: q.taskId };
  const [items, oldest] = await Promise.all([
    prisma.agentExecutionEvent.findMany({ where: { ...where, sequence: { gt: q.after } }, orderBy: { sequence: "asc" }, take: q.limit }),
    prisma.agentExecutionEvent.findFirst({ where, orderBy: { sequence: "asc" }, select: { sequence: true } }),
  ]);
  res.json({ items, nextAfter: items.at(-1)?.sequence ?? q.after, oldestAvailableSequence: oldest?.sequence ?? null });
});
