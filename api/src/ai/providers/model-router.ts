import { ProviderError, type AIProviderClient, type ChatRequest, type ChatResult, type ProviderCapabilities } from "./types.js";

export type ModelModality = "text" | "structured-output" | "tool-calling" | "image-generation" | "image-editing" | "video-generation" | "audio-generation" | "embeddings";
export type VerifiedModel = {
  provider: string;
  model: string;
  checkedAt: string;
  modalities: ModelModality[];
  streaming: boolean;
  latencyMs: number | null;
  contextLimit: number | null;
  estimatedOutputCostPerMillion: number | null;
};
export type RouteRequest = {
  modality: ModelModality;
  preferredModel?: string;
  preferredProvider?: string;
  allowedProviders?: string[];
  streaming?: boolean;
  maxEstimatedOutputCost?: number;
  maxOutputTokens?: number;
};

/** Routes only capabilities observed by real probes. Unknown prices never mean free. */
export class ModelRouter {
  private models = new Map<string, { metadata: VerifiedModel; client: AIProviderClient }>();
  private failures = new Map<string, { count: number; until: number }>();
  constructor(private now: () => number = Date.now, private maxAgeMs = 24 * 60 * 60_000) {}
  private key(provider: string, model: string) { return JSON.stringify([provider, model]); }

  recordProbe(client: AIProviderClient, requestedModel: string, probe: ProviderCapabilities) {
    const key = this.key(client.id, requestedModel);
    if (!probe.chat.ok) { this.models.delete(key); return; }
    const checked = Date.parse(probe.checkedAt);
    if (!Number.isFinite(checked) || checked > this.now() + 60_000) throw new Error("Invalid model verification timestamp");
    const modalities: ModelModality[] = ["text"];
    if (probe.jsonMode === true) modalities.push("structured-output");
    if (probe.toolCalling === true) modalities.push("tool-calling");
    this.models.set(key, { client, metadata: {
      provider: client.id, model: requestedModel, checkedAt: probe.checkedAt, modalities,
      streaming: probe.streaming === true, latencyMs: probe.chat.latencyMs ?? null,
      contextLimit: null, estimatedOutputCostPerMillion: null,
    } });
  }

  catalog(): VerifiedModel[] { return [...this.models.values()].map(({ metadata }) => structuredClone(metadata)); }

  candidates(request: RouteRequest) {
    if (request.maxEstimatedOutputCost !== undefined && (!Number.isFinite(request.maxEstimatedOutputCost) || request.maxEstimatedOutputCost < 0)) throw new ProviderError("Invalid cost budget", "bad_request", false);
    const rows = [...this.models.values()].filter(({ metadata: m, client }) => {
      if (request.allowedProviders && !request.allowedProviders.includes(m.provider)) return false;
      if (!client.configured() || this.now() - Date.parse(m.checkedAt) > this.maxAgeMs || !m.modalities.includes(request.modality)) return false;
      if (request.streaming && !m.streaming) return false;
      if ((this.failures.get(this.key(m.provider, m.model))?.until ?? 0) > this.now()) return false;
      if (request.maxEstimatedOutputCost !== undefined) {
        if (m.estimatedOutputCostPerMillion === null || !request.maxOutputTokens) return false;
        if (m.estimatedOutputCostPerMillion * request.maxOutputTokens / 1_000_000 > request.maxEstimatedOutputCost) return false;
      }
      return true;
    });
    const score = (m: VerifiedModel) => (m.model === request.preferredModel ? 2 : 0) + (m.provider === request.preferredProvider ? 1 : 0);
    return rows.sort((a, b) => score(b.metadata) - score(a.metadata) || (a.metadata.latencyMs ?? Infinity) - (b.metadata.latencyMs ?? Infinity));
  }

  async execute(request: RouteRequest, chat: ChatRequest, options: {
    onDelta?: (delta: string) => void;
    onSelection?: (model: VerifiedModel, fallback: boolean) => void | Promise<void>;
  } = {}): Promise<ChatResult> {
    // This adapter only implements chat; metadata cannot silently turn it into a media generator.
    if (!["text", "structured-output"].includes(request.modality)) throw new ProviderError(`Configure an executable ${request.modality} adapter`, "not_configured", false);
    const candidates = this.candidates({ ...request, streaming: Boolean(options.onDelta) || request.streaming });
    if (!candidates.length) throw new ProviderError(`No verified configured model for ${request.modality}; test a compatible provider and review budget settings`, "not_configured", false);
    let last: unknown;
    for (const [index, { metadata, client }] of candidates.slice(0, 3).entries()) {
      if (chat.signal?.aborted) throw new ProviderError("Request aborted", "aborted", false);
      await options.onSelection?.(structuredClone(metadata), index > 0);
      let emitted = false;
      try {
        const req = { ...chat, model: metadata.model };
        const result = options.onDelta
          ? await client.stream(req, (delta) => { emitted = true; options.onDelta!(delta); })
          : await client.chat(req);
        this.failures.delete(this.key(metadata.provider, metadata.model));
        return result;
      } catch (error) {
        // Never splice another model's response into an already visible partial stream.
        if (emitted || !(error instanceof ProviderError) || !error.retryable || error.code === "aborted" || chat.signal?.aborted) throw error;
        const key = this.key(metadata.provider, metadata.model);
        const count = (this.failures.get(key)?.count ?? 0) + 1;
        this.failures.set(key, { count, until: count >= 3 ? this.now() + 60_000 : 0 });
        last = error;
      }
    }
    throw last;
  }
}
