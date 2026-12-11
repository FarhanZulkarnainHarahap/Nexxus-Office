import "./setup-env.js";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { createRelayServer, issueGrant } from "../src/ai/coding/llm-relay.js";
import { OpenHandsClient, pickTools, runCodingTask, sh, summarizeEvents, type OHEvent } from "../src/ai/coding/openhands.js";
import { prisma } from "../src/lib/prisma.js";
import { deleteObject, getObject } from "../src/storage/index.js";
import type { RunInput } from "../src/ai/agents/runner.js";

const servers: http.Server[] = [];
async function listen(handler: http.RequestListener | http.Server) {
  const server = handler instanceof http.Server ? handler : http.createServer(handler);
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const readJson = (req: http.IncomingMessage) => new Promise<Record<string, unknown>>((resolve) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => resolve(b ? (JSON.parse(b) as Record<string, unknown>) : {}));
});

let companyId: string | undefined;
afterAll(async () => {
  for (const s of servers) s.close();
  if (companyId) {
    for (const file of await prisma.fileObject.findMany({ where: { companyId } })) await deleteObject(file.storageKey);
    await prisma.fileObject.deleteMany({ where: { companyId } });
    await prisma.company.delete({ where: { id: companyId } });
  }
  await prisma.$disconnect();
});

describe("LLM relay", () => {
  it("accepts only live grant tokens, pins the model, counts usage and enforces limits", async () => {
    const seen: Record<string, unknown>[] = [];
    const auth: string[] = [];
    const upstream = await listen(async (req, res) => {
      auth.push(String(req.headers.authorization));
      seen.push(await readJson(req));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" } }], usage: { prompt_tokens: 100, completion_tokens: 20 } }));
    });
    const relay = await listen(createRelayServer({ upstreamBaseUrl: `${upstream}/v1`, upstreamApiKey: "real-9router-key" }));
    const grant = issueGrant({ companyId: "c", taskId: "t", model: "cc/pinned-model", ttlMs: 60_000, maxCalls: 2, maxTokens: 1_000_000 });
    const call = (token: string, body: unknown = { model: "expensive/other", messages: [{ role: "user", content: "hi" }] }) =>
      fetch(`${relay}/v1/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });

    expect((await call("nxr_wrong")).status).toBe(401);
    expect((await fetch(`${relay}/v1/chat/completions`, { method: "POST", body: "{}" })).status).toBe(401);
    const ok = await call(grant.token);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ choices: [{ message: { content: "ok" } }] });
    expect(seen[0]?.model).toBe("cc/pinned-model");
    expect(auth[0]).toBe("Bearer real-9router-key");
    expect(grant.usage()).toEqual({ calls: 1, input: 100, output: 20, model: "cc/pinned-model" });
    expect((await call(grant.token, { messages: "nope" })).status).toBe(400);
    expect((await fetch(`${relay}/v1/embeddings`, { method: "POST", headers: { authorization: `Bearer ${grant.token}` }, body: "{}" })).status).toBe(404);
    const models = await (await fetch(`${relay}/v1/models`, { headers: { authorization: `Bearer ${grant.token}` } })).json();
    expect(models).toMatchObject({ data: [{ id: "cc/pinned-model" }] });
    expect((await call(grant.token)).status).toBe(200);
    expect((await call(grant.token)).status).toBe(429); // maxCalls = 2
    grant.revoke();
    expect((await call(grant.token)).status).toBe(401);

    const small = issueGrant({ companyId: "c", taskId: "t", model: "m", ttlMs: 60_000, maxCalls: 10, maxTokens: 50 });
    expect((await call(small.token)).status).toBe(200);
    expect((await call(small.token)).status).toBe(429); // 120 tokens > 50
    const expired = issueGrant({ companyId: "c", taskId: "t", model: "m", ttlMs: -1, maxCalls: 10, maxTokens: 1000 });
    expect((await call(expired.token)).status).toBe(401);
  });

  it("streams responses through and reads usage from the final chunk", async () => {
    const upstream = await listen(async (req, res) => {
      const body = await readJson(req);
      expect(body.stream_options).toEqual({ include_usage: true });
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write('data: {"choices":[{"delta":{"content":"he"}}]}\n\n');
      res.write('data: {"choices":[],"usage":{"prompt_tokens":7,"completion_tokens":3}}\n\n');
      res.end("data: [DONE]\n\n");
    });
    const relay = await listen(createRelayServer({ upstreamBaseUrl: upstream, upstreamApiKey: "k" }));
    const grant = issueGrant({ companyId: "c", taskId: "t", model: "m", ttlMs: 60_000, maxCalls: 5, maxTokens: 1000 });
    const res = await fetch(`${relay}/v1/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${grant.token}` }, body: JSON.stringify({ stream: true, messages: [] }) });
    expect(await res.text()).toContain("[DONE]");
    expect(grant.usage()).toMatchObject({ calls: 1, input: 7, output: 3 });
  });
});

describe("OpenHands helpers", () => {
  it("quotes shell strings and picks the server's tool names", () => {
    expect(sh("a'b")).toBe(`'a'\\''b'`);
    expect(pickTools(["TerminalTool", "FileEditorTool", "TaskTrackerTool", "BrowserToolSet"])).toEqual(["TerminalTool", "FileEditorTool", "TaskTrackerTool"]);
    expect(pickTools(["terminal", "file_editor", "task_tracker", "browser_tool_set"])).toEqual(["terminal", "file_editor", "task_tracker"]);
    expect(pickTools([])).toEqual(["TerminalTool", "FileEditorTool", "TaskTrackerTool"]);
  });

  it("summarizes only what the event log shows", () => {
    const events: OHEvent[] = [
      { id: "1", kind: "ActionEvent", tool_name: "terminal", tool_call_id: "a", tool_call: { arguments: JSON.stringify({ command: "npm test" }) } },
      { id: "2", kind: "ObservationEvent", tool_name: "terminal", tool_call_id: "a", observation: { exit_code: 1 } },
      { id: "3", kind: "ActionEvent", tool_name: "file_editor", tool_call_id: "b", action: { command: "create", path: "/w/src/a.ts" } },
      { id: "4", kind: "ActionEvent", tool_name: "file_editor", tool_call_id: "c", action: { command: "view", path: "/w/README.md" } },
      { id: "5", kind: "ActionEvent", tool_name: "terminal", tool_call_id: "d", action: { command: "npm run build" } },
      { id: "6", kind: "AgentErrorEvent", tool_name: "terminal", tool_call_id: "e", error: "boom" },
      { id: "7", kind: "MessageEvent", source: "agent", llm_message: { role: "assistant", content: [{ type: "text", text: "Built it." }] } },
    ];
    expect(summarizeEvents(events)).toEqual({
      commands: [{ command: "npm test", exitCode: 1 }, { command: "npm run build", exitCode: null }],
      editedFiles: ["/w/src/a.ts"], errors: ["boom"], finalMessage: "Built it.", actions: 4,
    });
  });
});

describe("runCodingTask against a fake agent-server", () => {
  it("prepares the workspace, runs the agent through the relay and stores real deliverables", async () => {
    companyId = (await prisma.company.create({ data: { name: "OpenHands test" } })).id;
    const role = await prisma.employeeRole.create({ data: { companyId, key: "programmer", title: "Programmer" } });
    const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Raka" } });
    const task = await prisma.task.create({ data: { companyId, assigneeId: employee.id, title: "Hello API" } });

    const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
    let polls = 0;
    const zipBytes = Buffer.from("PK-fake-zip");
    const server = await listen(async (req, res) => {
      const url = req.url ?? "";
      const body = req.method === "POST" && !url.startsWith("/api/file/upload") ? await readJson(req) : undefined;
      calls.push({ method: req.method ?? "", path: url, body });
      expect(url === "/health" || req.headers["x-session-api-key"] === "sess-key").toBe(true);
      const json = (v: unknown) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
      if (url === "/health") return json({ ok: true });
      if (url === "/api/tools/") return json(["TerminalTool", "FileEditorTool", "TaskTrackerTool", "BrowserToolSet"]);
      if (url === "/api/bash/execute_bash_command") {
        const cmd = String(body?.command);
        if (cmd.includes("git status")) return json({ exit_code: 0, stdout: "A  server.js\nA  package.json\n", stderr: "" });
        return json({ exit_code: 0, stdout: "", stderr: "" });
      }
      if (url === "/api/conversations" && req.method === "POST") return json({ id: "conv-1", execution_status: "idle" });
      if (url === "/api/conversations/conv-1/run") { res.writeHead(409); return res.end("already running"); }
      if (url === "/api/conversations/conv-1") return json({ id: "conv-1", execution_status: ++polls >= 2 ? "finished" : "running" });
      if (url.startsWith("/api/conversations/conv-1/events/search")) {
        return json({ items: [
          { id: "1", kind: "ActionEvent", tool_name: "TerminalTool", tool_call_id: "a", tool_call: { arguments: JSON.stringify({ command: "node --test" }) } },
          { id: "2", kind: "ObservationEvent", tool_name: "TerminalTool", tool_call_id: "a", observation: { exit_code: 0 } },
          { id: "3", kind: "MessageEvent", source: "agent", llm_message: { role: "assistant", content: [{ type: "text", text: "Hello API built; node --test passes." }] } },
        ], next_page_id: null });
      }
      if (url.startsWith("/api/file/download/")) { res.writeHead(200); return res.end(zipBytes); }
      res.writeHead(404);
      res.end();
    });

    const logs: string[] = [];
    const input: RunInput = {
      task: { id: task.id, title: "Hello API", description: "Build a hello world HTTP API with a test", kind: "code", projectId: null, input: null, depth: 0, parentId: null },
      employee: { id: employee.id, name: "Raka", personality: "", instructions: "", model: null, role: { key: "programmer", title: "Programmer", instructions: "" }, companyName: "Test" },
      provider: {} as RunInput["provider"],
      ctx: { companyId, taskId: task.id, projectId: null, employeeId: employee.id, roleKey: "programmer", log: async (m) => { logs.push(m); } },
      signal: new AbortController().signal,
    };
    const { env } = await import("../src/config/env.js");
    Object.assign(env, { OPENHANDS_LLM_RELAY_URL: "http://worker:4100/v1", OPENHANDS_MODEL: "cc/coder", OPENHANDS_WORKSPACE_ROOT: "/workspace/nexxus" });
    const out = await runCodingTask(input, { client: new OpenHandsClient(server, "sess-key"), pollMs: 1 });

    expect(out.status).toBe("done");
    if (out.status !== "done") return;
    expect(out.summary).toContain("node --test passes");
    expect(out.files.map((f) => f.name)).toEqual(["hello-api.zip", "execution-report.md"]);
    const zipRow = await prisma.fileObject.findUniqueOrThrow({ where: { id: out.files[0]!.id } });
    expect(await getObject(zipRow.storageKey)).toEqual(zipBytes);
    const reportRow = await prisma.fileObject.findUniqueOrThrow({ where: { id: out.files[1]!.id } });
    const report = (await getObject(reportRow.storageKey)).toString();
    expect(report).toContain("**Result:** Finished");
    expect(report).toContain("| 1 | `node --test` | 0 |");
    expect(report).toContain("A  server.js");

    const create = calls.find((c) => c.path === "/api/conversations")!.body!;
    const agent = create.agent as { llm: Record<string, unknown>; tools: { name: string }[] };
    expect(agent.llm.model).toBe("openai/cc/coder");
    expect(agent.llm.base_url).toBe("http://worker:4100/v1");
    expect(String(agent.llm.api_key)).toMatch(/^nxr_/); // a relay grant, never the 9router key
    expect(agent.tools.map((t) => t.name)).toEqual(["TerminalTool", "FileEditorTool", "TaskTrackerTool"]);
    expect(create.workspace).toEqual({ kind: "LocalWorkspace", working_dir: `/workspace/nexxus/${companyId}/${task.id}` });
    expect(logs).toContain("Running: node --test");
  });
});
