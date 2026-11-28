import { env } from "../../config/env.js";
import { OpenAICompatibleProvider } from "./openai-compatible.js";
import type { AIProviderClient } from "./types.js";

/**
 * Provider registry. Credentials only ever come from server-side env vars.
 * The primary provider is the existing 9router gateway (OpenAI-compatible).
 * Additional authorised providers can be registered here as fallbacks.
 */
const providers = new Map<string, AIProviderClient>();

providers.set(
  "primary",
  new OpenAICompatibleProvider({
    id: "primary",
    name: "9router gateway",
    baseUrl: env.AI_PROVIDER_BASE_URL,
    apiKey: env.AI_PROVIDER_API_KEY,
    defaultModel: env.AI_DEFAULT_MODEL,
    timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  }),
);

export function getProvider(id = "primary"): AIProviderClient {
  return providers.get(id) ?? (providers.get("primary") as AIProviderClient);
}

export function listProviders(): AIProviderClient[] {
  return [...providers.values()];
}
