import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { listProviders, recordCompanyProbe, companyModelCatalog } from "../../ai/providers/registry.js";
import { capabilityRegistry } from "../../ai/tools/index.js";
import { loadMediaProviders } from "../../ai/media/registry.js";
import { listFormTemplates } from "../../ai/runtime/forms.js";

export const aiRouter = Router();

aiRouter.get("/capabilities", (_req, res) => {
  res.json({ items: capabilityRegistry.list() });
});

aiRouter.get("/model-catalog", async (req, res) => {
  res.json({ items: await companyModelCatalog(authOf(req).cid) });
});

aiRouter.get("/form-templates", (_req, res) => {
  res.json({ items: listFormTemplates() });
});

/** Tenant-owned choices for schema-driven forms. Values are opaque database IDs. */
aiRouter.get("/resource-catalog", async (req, res) => {
  const { cid } = authOf(req);
  const [files, projects, offices, integrations, models] = await Promise.all([
    prisma.fileObject.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, name: true, mimeType: true, kind: true } }),
    prisma.project.findMany({ where: { companyId: cid }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, name: true } }),
    prisma.office.findMany({ where: { companyId: cid }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, name: true } }),
    prisma.aIProvider.findMany({ where: { companyId: cid, enabled: true }, orderBy: [{ priority: "desc" }, { name: "asc" }], select: { id: true, name: true, kind: true } }),
    prisma.aIModel.findMany({ where: { provider: { companyId: cid, enabled: true } }, orderBy: { name: "asc" }, take: 300, select: { id: true, name: true, verification: true, provider: { select: { name: true } } } }),
  ]);
  res.json({
    files: files.map(file => ({ id: file.id, label: file.name, meta: { mimeType: file.mimeType, kind: file.kind } })),
    workspaces: [...projects.map(project => ({ id: project.id, label: project.name, meta: { kind: "project" } })), ...offices.map(office => ({ id: office.id, label: office.name, meta: { kind: "office" } }))],
    integrations: integrations.map(provider => ({ id: provider.id, label: provider.name, meta: { kind: provider.kind } })),
    models: models.map(model => ({ id: model.id, label: model.name, meta: { provider: model.provider.name, verified: Object.keys(model.verification as object).length > 0 } })),
  });
});

aiRouter.get("/media/providers", async (_req, res) => {
  try { res.json({ items: (await loadMediaProviders()).catalog() }); }
  catch { res.status(503).json({ error: { code: "CONFIGURATION_REQUIRED", message: "Media provider configuration is invalid or inaccessible on the server" } }); }
});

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
  const { role, sub, cid } = authOf(req);
  if (role !== "OWNER" && role !== "ADMIN") return void res.status(403).json({ error: { code: "forbidden", message: "Admins only" } });
  const provider = listProviders().find((p) => p.id === req.params.id);
  if (!provider) return void res.status(404).json({ error: { code: "not_found", message: "Unknown provider" } });
  if (!provider.configured()) {
    return void res.json({ status: "BLOCKED", reason: "AI_PROVIDER_BASE_URL / AI_DEFAULT_MODEL are not set on the API server", capabilities: null });
  }
  const model = typeof req.body?.model === "string" ? req.body.model.slice(0, 120) : undefined;
  const [health, capabilities] = await Promise.all([provider.health(), provider.probe(model)]);
  await recordCompanyProbe(cid, provider.id, model ?? provider.defaultModel, capabilities);
  await prisma.auditLog.create({ data: { userId: sub, action: "ai.provider.test", target: provider.id, data: { ok: capabilities.chat.ok } } });
  res.json({ status: capabilities.chat.ok ? "OK" : "FAILED", health, capabilities });
});

aiRouter.get("/models", async (_req, res) => {
  const out = await Promise.all(
    listProviders().map(async (p) => {
      const health = p.configured() ? await p.health() : null;
      return { provider: p.id, configured: p.configured(), models: health?.models ?? [], advertisedModels: health?.advertisedModels ?? [] };
    }),
  );
  res.json({ items: out });
});
