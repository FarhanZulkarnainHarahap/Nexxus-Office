/**
 * LLM relay for the OpenHands sandbox.
 *
 * The coding agent runs inside a container that also executes AI-written code, so anything handed
 * to the agent (including its LLM API key) must be treated as readable by that code. Instead of the
 * real 9router key, each coding run gets a short-lived grant token that only works here: the relay
 * pins the model, caps calls and tokens, and forwards to 9router with the real key, which never
 * leaves the worker. The relay listens inside the worker container only (never published).
 */
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import { logger } from "../../lib/logger.js";

export type Grant = {
  companyId: string;
  taskId: string;
  model: string;
  expiresAt: number;
  maxCalls: number;
  maxTokens: number;
  calls: number;
  inputTokens: number;
  outputTokens: number;
};

const grants = new Map<string, Grant>();
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export function issueGrant(input: { companyId: string; taskId: string; model: string; ttlMs: number; maxCalls: number; maxTokens: number }) {
  const token = `nxr_${randomBytes(32).toString("base64url")}`;
  const key = hash(token);
  const grant: Grant = { companyId: input.companyId, taskId: input.taskId, model: input.model, expiresAt: Date.now() + input.ttlMs, maxCalls: input.maxCalls, maxTokens: input.maxTokens, calls: 0, inputTokens: 0, outputTokens: 0 };
  grants.set(key, grant);
  return {
    token,
    usage: () => ({ calls: grant.calls, input: grant.inputTokens, output: grant.outputTokens, model: grant.model }),
    revoke: () => { grants.delete(key); },
  };
}

function lookup(header: string | undefined): Grant | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  if (!m) return null;
  const key = hash(m[1] ?? "");
  const g = grants.get(key);
  if (!g) return null;
  if (Date.now() > g.expiresAt) {
    grants.delete(key);
    return null;
  }
  return g;
}

function addUsage(g: Grant, usage: unknown) {
  const u = usage as { prompt_tokens?: number; completion_tokens?: number } | null | undefined;
  if (!u) return;
  if (Number.isFinite(u.prompt_tokens)) g.inputTokens += u.prompt_tokens!;
  if (Number.isFinite(u.completion_tokens)) g.outputTokens += u.completion_tokens!;
}

const MAX_BODY = 32 * 1024 * 1024;

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("too_large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const fail = (res: http.ServerResponse, status: number, message: string, type = "invalid_request_error") => send(res, status, { error: { message, type } });

export type RelayOptions = { upstreamBaseUrl: string; upstreamApiKey: string; fetchImpl?: typeof fetch; timeoutMs?: number };

export function createRelayServer(opts: RelayOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  const upstream = opts.upstreamBaseUrl.replace(/\/+$/, "");
  return http.createServer(async (req, res) => {
    try {
      const url = (req.url ?? "").split("?")[0]!.replace(/\/+$/, "");
      const grant = lookup(req.headers.authorization);
      if (!grant) return fail(res, 401, "Invalid or expired relay token", "authentication_error");

      if (req.method === "GET" && url === "/v1/models") {
        return send(res, 200, { object: "list", data: [{ id: grant.model, object: "model", owned_by: "nexxus" }] });
      }
      if (req.method !== "POST" || url !== "/v1/chat/completions") return fail(res, 404, "Only /v1/chat/completions is available");

      if (grant.calls >= grant.maxCalls) return fail(res, 429, "Model call limit for this coding run reached", "rate_limit_error");
      if (grant.inputTokens + grant.outputTokens >= grant.maxTokens) return fail(res, 429, "Token budget for this coding run exhausted", "rate_limit_error");

      let body: Record<string, unknown>;
      try {
        body = JSON.parse((await readBody(req)).toString("utf8")) as Record<string, unknown>;
      } catch (e) {
        return fail(res, (e as Error).message === "too_large" ? 413 : 400, "Request body must be JSON (max 32 MB)");
      }
      if (!body || typeof body !== "object" || !Array.isArray(body.messages)) return fail(res, 400, "messages is required");
      body.model = grant.model; // the sandbox cannot pick a different (or more expensive) model
      const stream = body.stream === true;
      if (stream) body.stream_options = { ...(body.stream_options as object | undefined), include_usage: true };
      grant.calls += 1;

      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), opts.timeoutMs ?? 10 * 60_000);
      req.on("close", () => { if (!res.writableEnded) abort.abort(); });
      let upstreamRes: Response;
      try {
        upstreamRes = await doFetch(`${upstream}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${opts.upstreamApiKey}` },
          body: JSON.stringify(body),
          signal: abort.signal,
        });
      } catch (e) {
        clearTimeout(timer);
        logger.warn({ err: (e as Error).message, taskId: grant.taskId }, "llm relay upstream unreachable");
        return fail(res, 502, "Model gateway unreachable", "api_error");
      }

      const type = upstreamRes.headers.get("content-type") ?? "application/json";
      if (!stream || !upstreamRes.body) {
        const text = await upstreamRes.text();
        clearTimeout(timer);
        try {
          addUsage(grant, (JSON.parse(text) as { usage?: unknown }).usage);
        } catch {
          /* non-JSON error body: pass through */
        }
        res.writeHead(upstreamRes.status, { "content-type": type });
        return res.end(text);
      }

      res.writeHead(upstreamRes.status, { "content-type": type, "cache-control": "no-cache" });
      const decoder = new TextDecoder();
      let tail = "";
      const reader = upstreamRes.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
        tail = (tail + decoder.decode(value, { stream: true })).slice(-8192);
      }
      clearTimeout(timer);
      // With include_usage the last data chunk carries the totals.
      for (const line of tail.split("\n").reverse()) {
        const m = /^data:\s*(\{.*\})\s*$/.exec(line.trim());
        if (!m) continue;
        try {
          const usage = (JSON.parse(m[1] ?? "{}") as { usage?: unknown }).usage;
          if (usage) {
            addUsage(grant, usage);
            break;
          }
        } catch {
          /* partial chunk */
        }
      }
      res.end();
    } catch (e) {
      logger.warn({ err: (e as Error).message }, "llm relay error");
      if (!res.headersSent) fail(res, 500, "Relay error", "api_error");
      else res.end();
    }
  });
}

/** Starts the relay on all interfaces of the worker container; Docker networking limits who can reach it. */
export function startRelay(port: number, opts: RelayOptions) {
  const server = createRelayServer(opts);
  server.listen(port, "0.0.0.0", () => logger.info({ port }, "OpenHands LLM relay listening"));
  return server;
}
