import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

export const notificationsRouter = Router();

notificationsRouter.get("/", async (req, res) => {
  const { sub } = authOf(req);
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: sub }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.notification.count({ where: { userId: sub, readAt: null } }),
  ]);
  res.json({ items, unread });
});

notificationsRouter.post("/read", validate({ body: z.object({ ids: z.array(z.string()).max(200).optional() }) }), async (req, res) => {
  const { sub } = authOf(req);
  await prisma.notification.updateMany({ where: { userId: sub, readAt: null, id: req.body.ids ? { in: req.body.ids } : undefined }, data: { readAt: new Date() } });
  res.status(204).end();
});
