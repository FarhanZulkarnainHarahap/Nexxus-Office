import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

export const activityRouter = Router();

const query = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.iso.datetime().optional(),
  employeeId: z.string().optional(),
  kind: z.string().max(40).optional(),
});

activityRouter.get("/", validate({ query }), async (req, res) => {
  const { cid } = authOf(req);
  const q = res.locals.query as z.infer<typeof query>;
  const items = await prisma.activityLog.findMany({
    where: { companyId: cid, employeeId: q.employeeId, kind: q.kind ? { startsWith: q.kind } : undefined, createdAt: q.before ? { lt: new Date(q.before) } : undefined },
    orderBy: { createdAt: "desc" },
    take: q.limit,
    include: { employee: { select: { id: true, name: true, accentColor: true, avatarUrl: true } } },
  });
  res.json({ items });
});
