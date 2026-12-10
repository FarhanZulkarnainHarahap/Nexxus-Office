import { z } from "zod";
import { ProviderError, type AIProviderClient, type ChatMessage } from "./types.js";

/**
 * Structured output: asks for JSON (response_format when supported, otherwise prompt-enforced),
 * extracts the first JSON object and validates it with zod. One repair attempt on invalid output.
 */
export async function chatJSON<T>(provider: AIProviderClient, messages: ChatMessage[], schema: z.ZodType<T>, opts: { model?: string; signal?: AbortSignal; maxTokens?: number } = {}) {
  const ask = async (msgs: ChatMessage[]) => provider.chat({ messages: msgs, json: true, model: opts.model, signal: opts.signal, maxTokens: opts.maxTokens, temperature: 0.2 });
  const sys: ChatMessage = { role: "system", content: "Respond with ONE valid JSON object only — no prose, no code fences." };
  let res = await ask([sys, ...messages]);
  let parsed = tryParse(res.content, schema);
  if (!parsed.ok) {
    res = await ask([sys, ...messages, { role: "assistant", content: res.content }, { role: "user", content: `That was not valid for the required schema (${parsed.error}). Return only the corrected JSON object.` }]);
    parsed = tryParse(res.content, schema);
  }
  if (!parsed.ok) throw new ProviderError(`Model did not return valid structured output: ${parsed.error}`, "bad_request", false);
  return { data: parsed.data, result: res };
}

function tryParse<T>(text: string, schema: z.ZodType<T>): { ok: true; data: T } | { ok: false; error: string } {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "no JSON object found" };
  try {
    const r = schema.safeParse(JSON.parse(text.slice(start, end + 1)));
    return r.success ? { ok: true, data: r.data } : { ok: false, error: z.prettifyError(r.error).slice(0, 400) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
