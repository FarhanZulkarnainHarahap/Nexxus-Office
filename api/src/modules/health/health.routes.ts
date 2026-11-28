import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { pingQueue, queueStats } from "../../queues/index.js";
import { requireAuth, authOf } from "../../middleware/auth.js";
import { openApiDocument } from "./openapi.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

/** Readiness: the API needs the database; Redis is required for jobs and cross-process events. */
healthRouter.get("/ready", async (_req, res) => {
  const db = await prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
  const redis = await pingQueue();
  res.status(db && redis ? 200 : 503).json({ status: db && redis ? "ready" : "degraded", checks: { database: db, redis } });
});

healthRouter.get("/openapi.json", (_req, res) => {
  res.json(openApiDocument());
});

/** Queue monitoring (admins). */
healthRouter.get("/system/queues", requireAuth, async (req, res) => {
  const { role } = authOf(req);
  if (role !== "OWNER" && role !== "ADMIN") return void res.status(403).json({ error: { code: "forbidden", message: "Admins only" } });
  res.json({ queues: await queueStats() });
});
