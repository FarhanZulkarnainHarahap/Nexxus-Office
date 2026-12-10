import OpenAI, { APIError, APIConnectionTimeoutError, APIUserAbortError } from "openai";
import { ProviderError, type AIProviderClient, type ChatRequest, type ChatResult, type ProviderCapabilities, type ProviderHealth } from "./types.js";

type Options = { id: string; name: string; baseUrl: string; apiKey: string; defaultModel: string; timeoutMs: number };

/**
 * Works with any OpenAI-compatible endpoint (9router, LiteLLM, vLLM, OpenAI…).
 * Retries are left to the job queue so attempts are visible in task executions.
 */
export class OpenAICompatibleProvider implements AIProviderClient {
  readonly id: string;
  readonly name: string;
  readonly defaultModel: string;
  private client: OpenAI | null;

  constructor(private opts: Options) {
    this.id = opts.id;
    this.name = opts.name;
    this.defaultModel = opts.defaultModel;
    this.client = opts.baseUrl
      ? new OpenAI({ baseURL: opts.baseUrl, apiKey: opts.apiKey || "none", timeout: opts.timeoutMs, maxRetries: 0 })
      : null;
  }

  configured() {
    return Boolean(this.client && this.defaultModel);
  }

  private require(req: ChatRequest) {
    if (!this.client) throw new ProviderError(`Provider "${this.id}" has no base URL configured`, "not_configured", false);
    const model = req.model || this.defaultModel;
    if (!model) throw new ProviderError(`Provider "${this.id}" has no model configured`, "not_configured", false);
    return { client: this.client, model };
  }

  async chat(req: ChatRequest): Promise<ChatResult> {
    const { client, model } = this.require(req);
    const t0 = Date.now();
    try {
      const r = await client.chat.completions.create(
        { model, messages: req.messages, temperature: req.temperature, max_tokens: req.maxTokens, ...(req.json && this.jsonMode !== false ? { response_format: { type: "json_object" as const } } : {}) },
        { signal: req.signal },
      );
      return {
        content: r.choices[0]?.message?.content ?? "",
        model: r.model || model,
        provider: this.id,
        usage: r.usage ? { inputTokens: r.usage.prompt_tokens, outputTokens: r.usage.completion_tokens } : undefined,
        latencyMs: Date.now() - t0,
      };
    } catch (err) {
      throw normalise(err);
    }
  }

  async stream(req: ChatRequest, onDelta: (delta: string) => void): Promise<ChatResult> {
    const { client, model } = this.require(req);
    const t0 = Date.now();
    let content = "";
    let usage: ChatResult["usage"];
    let usedModel = model;
    try {
      const s = await client.chat.completions.create(
        { model, messages: req.messages, temperature: req.temperature, max_tokens: req.maxTokens, stream: true, stream_options: { include_usage: true } },
        { signal: req.signal },
      );
      for await (const chunk of s) {
        if (chunk.model) usedModel = chunk.model;
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          content += delta;
          onDelta(delta);
        }
        if (chunk.usage) usage = { inputTokens: chunk.usage.prompt_tokens, outputTokens: chunk.usage.completion_tokens };
      }
      return { content, model: usedModel, provider: this.id, usage, latencyMs: Date.now() - t0 };
    } catch (err) {
      throw normalise(err);
    }
  }

  /** Cached result of the last probe (null = unknown). */
  private jsonMode: boolean | null = null;

  async probe(model?: string): Promise<ProviderCapabilities> {
    const out: ProviderCapabilities = { checkedAt: new Date().toISOString(), chat: { ok: false }, streaming: null, jsonMode: null, toolCalling: null, usageReporting: null };
    if (!this.client) {
      out.chat.error = "not configured";
      return out;
    }
    const m = model || this.defaultModel;
    const ping = [{ role: "user" as const, content: "Reply with the single word: pong" }];
    try {
      const r = await this.chat({ messages: ping, model: m, maxTokens: 5 });
      out.chat = { ok: true, latencyMs: r.latencyMs, model: r.model };
      out.usageReporting = Boolean(r.usage);
    } catch (e) {
      out.chat = { ok: false, error: (e as Error).message };
      return out;
    }
    try {
      let n = 0;
      await this.stream({ messages: ping, model: m, maxTokens: 5 }, () => void n++);
      out.streaming = n > 0;
    } catch {
      out.streaming = false;
    }
    try {
      const r = await this.client.chat.completions.create({ model: m, messages: [{ role: "user", content: 'Return {"ok":true} as JSON.' }], response_format: { type: "json_object" }, max_tokens: 20 });
      JSON.parse(r.choices[0]?.message?.content ?? "");
      out.jsonMode = true;
    } catch {
      out.jsonMode = false;
    }
    this.jsonMode = out.jsonMode;
    try {
      const r = await this.client.chat.completions.create({
        model: m,
        messages: [{ role: "user", content: "Call the get_time tool." }],
        tools: [{ type: "function", function: { name: "get_time", description: "Returns the time", parameters: { type: "object", properties: {} } } }],
        max_tokens: 30,
      });
      out.toolCalling = Boolean(r.choices[0]?.message?.tool_calls?.length);
    } catch {
      out.toolCalling = false;
    }
    return out;
  }

  async health(): Promise<ProviderHealth> {
    if (!this.client) return { ok: false, error: "not configured" };
    const t0 = Date.now();
    try {
      const list = await this.client.models.list({ timeout: 8000 });
      const safeKeys = ["vision", "pdf", "audioInput", "videoInput", "imageOutput", "audioOutput", "videoOutput", "imageEditing", "tools", "reasoning", "contextWindow", "maxOutput"];
      const advertisedModels = list.data.map((model) => {
        const advertised = (model as unknown as { capabilities?: Record<string, unknown> }).capabilities;
        const capabilities = Object.fromEntries(safeKeys.flatMap((key) => {
          const value = advertised?.[key];
          return typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) ? [[key, value]] : [];
        })) as Record<string, boolean | number>;
        return { id: model.id, capabilities, verification: "ADVERTISED_ONLY" as const };
      });
      return { ok: true, latencyMs: Date.now() - t0, models: list.data.map((m) => m.id), advertisedModels };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - t0, error: normalise(err).message };
    }
  }
}

function normalise(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  if (err instanceof APIUserAbortError) return new ProviderError("Request aborted", "aborted", false);
  if (err instanceof APIConnectionTimeoutError) return new ProviderError("Provider request timed out", "timeout", true);
  if (err instanceof APIError) {
    const s = err.status ?? 0;
    if (s === 401 || s === 403) return new ProviderError(`Provider rejected credentials (${s})`, "auth", false);
    if (s === 429) return new ProviderError("Provider rate limit reached", "rate_limited", true);
    if (s >= 400 && s < 500) return new ProviderError(`Provider rejected request (${s}): ${err.message}`, "bad_request", false);
    return new ProviderError(`Provider error (${s || "network"}): ${err.message}`, "upstream", true);
  }
  return new ProviderError(err instanceof Error ? err.message : String(err), "upstream", true);
}
