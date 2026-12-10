export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatRequest = {
  messages: ChatMessage[];
  /** Ask for a JSON object (uses response_format when the provider supports it). */
  json?: boolean;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
};

export type ChatResult = {
  content: string;
  model: string;
  provider: string;
  usage?: { inputTokens: number; outputTokens: number };
  latencyMs: number;
};

export type AdvertisedModel = { id: string; capabilities: Record<string, boolean | number>; verification: "ADVERTISED_ONLY" };
export type ProviderHealth = { ok: boolean; latencyMs?: number; error?: string; models?: string[]; advertisedModels?: AdvertisedModel[] };

export type ProviderCapabilities = {
  checkedAt: string;
  chat: { ok: boolean; latencyMs?: number; model?: string; error?: string };
  streaming: boolean | null;
  jsonMode: boolean | null;
  toolCalling: boolean | null;
  usageReporting: boolean | null;
};

/** Normalised provider error. `retryable` drives BullMQ retry decisions. */
export class ProviderError extends Error {
  constructor(message: string, public code: "not_configured" | "auth" | "rate_limited" | "timeout" | "aborted" | "bad_request" | "upstream", public retryable: boolean) {
    super(message);
  }
}

export interface AIProviderClient {
  readonly id: string;
  readonly name: string;
  readonly defaultModel: string;
  configured(): boolean;
  chat(req: ChatRequest): Promise<ChatResult>;
  stream(req: ChatRequest, onDelta: (delta: string) => void): Promise<ChatResult>;
  health(): Promise<ProviderHealth>;
  /** Live probe of the real endpoint (never assumed from the brand name). */
  probe(model?: string): Promise<ProviderCapabilities>;
}
