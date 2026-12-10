import { expect, it, vi } from "vitest";
import { ModelRouter } from "../src/ai/providers/model-router.js";
import { ProviderError, type AIProviderClient, type ProviderCapabilities } from "../src/ai/providers/types.js";
const timestamp = Date.now();
const probe: ProviderCapabilities = { checkedAt: new Date(timestamp).toISOString(), chat: { ok: true, latencyMs: 10 }, streaming: true, jsonMode: true, toolCalling: false, usageReporting: true };
const request = { messages: [{ role: "user" as const, content: "test" }] };
const provider = (id: string): AIProviderClient => ({
  id, name: id, defaultModel: "tested", configured: () => true,
  health: async () => ({ ok: true }), probe: async () => probe,
  chat: vi.fn(async () => ({ content: id, model: "tested", provider: id, latencyMs: 1 })),
  stream: vi.fn(async (_req, delta) => { delta(id); return { content: id, model: "tested", provider: id, latencyMs: 1 }; }),
});
it("does not infer media capability from a successful text probe", async () => {
  const router = new ModelRouter(() => timestamp);
  router.recordProbe(provider("a"), "tested", probe);
  expect(router.catalog()[0]?.modalities).toEqual(["text", "structured-output"]);
  expect(router.candidates({ modality: "image-generation" })).toHaveLength(0);
  await expect(router.execute({ modality: "video-generation" }, request)).rejects.toMatchObject({ code: "not_configured" });
});
it("selects preferences and falls back only across allowed verified providers", async () => {
  const router = new ModelRouter(() => timestamp);
  const a = provider("a"), b = provider("b");
  a.chat = vi.fn(async () => { throw new ProviderError("offline", "upstream", true); });
  router.recordProbe(a, "tested", probe);
  router.recordProbe(b, "tested", probe);
  const selected = vi.fn();
  expect((await router.execute({ modality: "text", preferredProvider: "a" }, request, { onSelection: selected })).provider).toBe("b");
  expect(selected.mock.calls.map((call) => call[1])).toEqual([false, true]);
  await expect(router.execute({ modality: "text", allowedProviders: ["a"] }, request)).rejects.toThrow("offline");
});
it("never switches provider after partial streaming output", async () => {
  const router = new ModelRouter(() => timestamp);
  const a = provider("a"), b = provider("b");
  a.stream = vi.fn(async (_req, delta) => { delta("partial"); throw new ProviderError("offline", "upstream", true); });
  router.recordProbe(a, "tested", probe); router.recordProbe(b, "tested", probe);
  const onDelta = vi.fn();
  await expect(router.execute({ modality: "text", preferredProvider: "a" }, request, { onDelta })).rejects.toThrow("offline");
  expect(b.stream).not.toHaveBeenCalled();
  expect(onDelta).toHaveBeenCalledWith("partial");
});
it("opens circuit after three failures and allows a later recovery attempt", async () => {
  let now = timestamp;
  const router = new ModelRouter(() => now);
  const a = provider("a");
  a.chat = vi.fn(async () => { throw new ProviderError("offline", "upstream", true); });
  router.recordProbe(a, "tested", probe);
  for (let i = 0; i < 3; i++) await expect(router.execute({ modality: "text" }, request)).rejects.toThrow("offline");
  expect(router.candidates({ modality: "text" })).toHaveLength(0);
  now += 60_001;
  expect(router.candidates({ modality: "text" })).toHaveLength(1);
});
it("rejects unknown prices for cost-limited routing and stale verification", () => {
  let now = timestamp;
  const router = new ModelRouter(() => now, 1000);
  router.recordProbe(provider("a"), "tested", probe);
  expect(router.candidates({ modality: "text", maxEstimatedOutputCost: 1, maxOutputTokens: 100 })).toHaveLength(0);
  now += 1001;
  expect(router.candidates({ modality: "text" })).toHaveLength(0);
});
it("respects cancellation and does not retry nonretryable failures", async () => {
  const router = new ModelRouter(() => timestamp);
  const a = provider("a"), b = provider("b");
  router.recordProbe(a, "tested", probe); router.recordProbe(b, "tested", probe);
  await expect(router.execute({ modality: "text" }, { ...request, signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "aborted" });
  expect(a.chat).not.toHaveBeenCalled();
  a.chat = vi.fn(async () => { throw new ProviderError("auth", "auth", false); });
  await expect(router.execute({ modality: "text", preferredProvider: "a" }, request)).rejects.toThrow("auth");
  expect(b.chat).not.toHaveBeenCalled();
});
it("removes failed verification and never reports unknown metadata as measured", () => {
  const router = new ModelRouter(() => timestamp);
  const a = provider("a");
  router.recordProbe(a, "tested", probe);
  expect(router.catalog()[0]).toMatchObject({ contextLimit: null, estimatedOutputCostPerMillion: null });
  router.recordProbe(a, "tested", { ...probe, chat: { ok: false } });
  expect(router.catalog()).toEqual([]);
});
