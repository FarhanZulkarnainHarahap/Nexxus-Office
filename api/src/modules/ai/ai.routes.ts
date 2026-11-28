import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { listProviders } from "../../ai/providers/registry.js";

export const aiRouter = Router();

/** Provider status without any credential material. */
aiRouter.get("/providers", async (_req, res) => {
  const items = await Promise.all(
    listProviders().map(async (p) => ({
      id: p.id,
      name: p.name,
      configured: p.configured(),
      defaultModel: p.defaultModel || null,
      health: p.configured() ? await p.health() : { ok: false, error: "not configured" },
    })),
  );
  res.json({ items });
});

aiRouter.get("/usage", async (req, res) => {
  const { cid } = authOf(req);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await prisma.taskExecution.groupBy({
    by: ["model"],
    where: { task: { companyId: cid }, startedAt: { gte: since } },
    _sum: { inputTokens: true, outputTokens: true },
    _count: true,
  });
  res.json({
    since: since.toISOString(),
    items: rows.map((r) => ({ model: r.model, runs: r._count, inputTokens: r._sum.inputTokens ?? 0, outputTokens: r._sum.outputTokens ?? 0 })),
  });
});

/** Live connection test + capability detection against the real endpoint (OWNER/ADMIN). */
aiRouter.post("/providers/:id/test", async (req, res) => {
  const { role, sub } = authOf(req);
  if (role !== "OWNER" && role !== "ADMIN") return void res.status(403).json({ error: { code: "forbidden", message: "Admins only" } });
  const provider = listProviders().find((p) => p.id === req.params.id);
  if (!provider) return void res.status(404).json({ error: { code: "not_found", message: "Unknown provider" } });
  if (!provider.configured()) {
    return void res.json({ status: "BLOCKED", reason: "AI_PROVIDER_BASE_URL / AI_DEFAULT_MODEL are not set on the API server", capabilities: null });
  }
  const model = typeof req.body?.model === "string" ? req.body.model.slice(0, 120) : undefined;
  const [health, capabilities] = await Promise.all([provider.health(), provider.probe(model)]);
  await prisma.auditLog.create({ data: { userId: sub, action: "ai.provider.test", target: provider.id, data: { ok: capabilities.chat.ok } } });
  res.json({ status: capabilities.chat.ok ? "OK" : "FAILED", health, capabilities });
});

aiRouter.get("/models", async (_req, res) => {
  const out = await Promise.all(
    listProviders().map(async (p) => ({ provider: p.id, configured: p.configured(), models: p.configured() ? ((await p.health()).models ?? []) : [] })),
  );
  res.json({ items: out });
});
