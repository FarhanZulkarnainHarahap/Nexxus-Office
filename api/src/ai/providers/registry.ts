import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { OpenAICompatibleProvider } from "./openai-compatible.js";
import { ModelRouter } from "./model-router.js";
import { ProviderError, type AIProviderClient, type ChatRequest, type ProviderCapabilities } from "./types.js";

const providers = new Map<string, AIProviderClient>();
const rawProviders = new Map<string, AIProviderClient>();
const fingerprints = new Map<string, string>();
export const modelRouter = new ModelRouter();
const probes = new Map<string, Promise<void>>();

function unavailableProvider(id: string): AIProviderClient {
  const message = "Selected AI provider is unavailable; configure and enable it in this company";
  return {
    id, name: "Unavailable provider", defaultModel: "", configured: () => false,
    chat: async () => { throw new ProviderError(message, "not_configured", false); },
    stream: async () => { throw new ProviderError(message, "not_configured", false); },
    health: async () => ({ ok: false, error: message }),
    probe: async () => ({ checkedAt: new Date().toISOString(), chat: { ok: false, error: message }, streaming: null, jsonMode: null, toolCalling: null, usageReporting: null }),
  };
}

/** Registration is trusted server configuration, never arbitrary model-supplied endpoints. */
export function registerProvider(raw: AIProviderClient, configurationIdentity: string) {
  if (providers.has(raw.id)) throw new Error(`Duplicate provider: ${raw.id}`);
  rawProviders.set(raw.id, raw);
  fingerprints.set(raw.id, createHash("sha256").update(configurationIdentity).digest("hex"));
  const verify = async (request: ChatRequest) => {
    if (!raw.configured()) throw new ProviderError("Configure the AI provider endpoint and default model", "not_configured", false);
    const model = request.model ?? raw.defaultModel;
    const known = modelRouter.catalog().find((item) => item.provider === raw.id && item.model === model);
    if (known && Date.now() - Date.parse(known.checkedAt) < 24 * 60 * 60_000) return;
    const key = JSON.stringify([raw.id, model]);
    let probe = probes.get(key);
    if (!probe) {
      probe = raw.probe(model).then((result) => {
        modelRouter.recordProbe(raw, model, result);
        if (!result.chat.ok) throw new ProviderError("Model verification failed; test the selected provider in AI settings", "not_configured", false);
      }).finally(() => { probes.delete(key); });
      probes.set(key, probe);
    }
    await probe;
  };
  const route = async (request: ChatRequest, onDelta?: (delta: string) => void) => {
    if (request.signal?.aborted) throw new ProviderError("Request aborted", "aborted", false);
    await verify(request);
    return modelRouter.execute({
      modality: request.json ? "structured-output" : "text",
      preferredModel: request.model ?? raw.defaultModel, preferredProvider: raw.id,
      allowedProviders: [raw.id], maxOutputTokens: request.maxTokens,
    }, request, { onDelta });
  };
  providers.set(raw.id, {
    id: raw.id, name: raw.name, defaultModel: raw.defaultModel,
    configured: () => raw.configured(), health: () => raw.health(),
    chat: (request) => route(request), stream: (request, onDelta) => route(request, onDelta),
    probe: async (requestedModel) => {
      const result = await raw.probe(requestedModel);
      modelRouter.recordProbe(raw, requestedModel ?? raw.defaultModel, result);
      return result;
    },
  });
}

registerProvider(new OpenAICompatibleProvider({
  id: "primary", name: "9router gateway", baseUrl: env.AI_PROVIDER_BASE_URL,
  apiKey: env.AI_PROVIDER_API_KEY, defaultModel: env.AI_DEFAULT_MODEL, timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
}), JSON.stringify([env.AI_PROVIDER_BASE_URL, env.AI_PROVIDER_API_KEY, env.AI_DEFAULT_MODEL]));

/** Unknown IDs fail closed instead of silently using a different provider. */
export function getProvider(id = "primary"): AIProviderClient {
  return providers.get(id) ?? unavailableProvider(id);
}

/** Employee providerId is a database ID, not a runtime registry key. */
export async function getEmployeeProvider(companyId: string, providerId: string | null): Promise<AIProviderClient> {
  const row = await prisma.aIProvider.findFirst({ where: providerId ? { id: providerId, companyId } : { key: "primary", companyId } });
  if (providerId && !row) return unavailableProvider("unavailable");
  if (row && !row.enabled) return unavailableProvider(row.key);
  // Database configuration must never silently select unrelated server credentials/endpoints.
  if (row?.baseUrl && !(row.key === "primary" && row.baseUrl === env.AI_PROVIDER_BASE_URL)) return unavailableProvider(row.key);
  if (row?.apiKeyEnv && row.apiKeyEnv !== "AI_PROVIDER_API_KEY") return unavailableProvider(row.key);
  if (row) {
    const raw = rawProviders.get(row.key);
    if (raw) for (const model of await prisma.aIModel.findMany({ where: { providerId: row.id } })) {
      const saved = validSnapshot(row.key, model.verification);
      if (saved) modelRouter.recordProbe(raw, model.name, saved.probe);
    }
  }
  return getProvider(row?.key ?? "primary");
}

export function listProviders(): AIProviderClient[] { return [...providers.values()]; }

const probeSchema = z.object({
  checkedAt: z.iso.datetime(),
  chat: z.object({ ok: z.boolean(), latencyMs: z.number().nonnegative().optional(), model: z.string().optional() }),
  streaming: z.boolean().nullable(), jsonMode: z.boolean().nullable(), toolCalling: z.boolean().nullable(), usageReporting: z.boolean().nullable(),
});
const snapshotSchema = z.object({ fingerprint: z.string(), probe: probeSchema });
function validSnapshot(provider: string, value: unknown) {
  const result = snapshotSchema.safeParse(value);
  if (!result.success || result.data.fingerprint !== fingerprints.get(provider)) return null;
  const age = Date.now() - Date.parse(result.data.probe.checkedAt);
  return age >= -60_000 && age < 24 * 60 * 60_000 ? result.data : null;
}

/** Persist only observed capability flags; upstream error bodies and secrets are excluded. */
export async function recordCompanyProbe(companyId: string, providerKey: string, model: string, probe: ProviderCapabilities) {
  const provider = providers.get(providerKey);
  const fingerprint = fingerprints.get(providerKey);
  if (!provider || !fingerprint) throw new ProviderError("Unknown provider", "not_configured", false);
  const row = await prisma.aIProvider.upsert({
    where: { companyId_key: { companyId, key: providerKey } },
    create: { companyId, key: providerKey, name: provider.name }, update: {},
  });
  const verification = { fingerprint, probe: probeSchema.parse(probe) };
  await prisma.aIModel.upsert({
    where: { providerId_name: { providerId: row.id, name: model } },
    create: { providerId: row.id, name: model, verification }, update: { verification },
  });
}

export async function companyModelCatalog(companyId: string) {
  const rows = await prisma.aIModel.findMany({ where: { provider: { companyId } }, include: { provider: true } });
  return rows.map((row) => {
    const snapshot = validSnapshot(row.provider.key, row.verification);
    return {
      id: row.id, provider: row.provider.key, model: row.name,
      configured: row.provider.enabled && getProvider(row.provider.key).configured(),
      verification: snapshot?.probe ?? null,
      status: !row.provider.enabled ? "disabled" : !snapshot ? "unverified" : snapshot.probe.chat.ok ? "verified" : "failed",
      contextLimit: row.contextSize, estimatedCost: null, rateLimit: null,
    };
  });
}
