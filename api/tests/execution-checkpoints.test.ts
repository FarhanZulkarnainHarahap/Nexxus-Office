import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkpoint, readCheckpoint } from "../src/ai/runtime/checkpoints.js";
import { perCallOutputLimit } from "../src/workers/task.processor.js";
import { pruneExecutionEvents, recordExecutionEvent } from "../src/ai/runtime/execution-events.js";

let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";

describe("execution checkpoints", () => {
  it("records bounded, versioned execution state", () => {
    const value = checkpoint("waiting_input", { provider: "primary", model: "verified-model", questionCount: 2 });
    expect(readCheckpoint(value)).toMatchObject({ version: 1, stage: "waiting_input", questionCount: 2 });
    expect(value.updatedAt).toMatch(/Z$/);
  });

  it("rejects malformed or executable-looking persisted data", () => {
    expect(readCheckpoint({ version: 1, stage: "running", updatedAt: "not-a-date" })).toBeNull();
    expect(readCheckpoint({ version: 1, stage: "running", updatedAt: new Date().toISOString(), script: "process.exit()" })).toBeNull();
  });

  it("caps each model call by the remaining daily budget", () => {
    expect(perCallOutputLimit({ ai: { maxOutputTokensPerCall: 2000 } }, 300)).toBe(300);
    expect(perCallOutputLimit({ ai: { maxOutputTokensPerCall: 2000 } }, Infinity)).toBe(2000);
    expect(perCallOutputLimit({}, Infinity)).toBe(4096);
  });
});

describe("checkpoint persistence", () => {
  beforeAll(async () => {
    ({ prisma } = await import("../src/lib/prisma.js"));
    const company = await prisma.company.create({ data: { name: `Checkpoint ${crypto.randomUUID()}` } });
    companyId = company.id;
  });
  afterAll(async () => {
    if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
    const { closeQueues } = await import("../src/queues/index.js");
    const { closeEventPublisher } = await import("../src/sockets/events.js");
    await closeQueues();
    await closeEventPublisher();
    await prisma.$disconnect();
  });

  it("persists an explicit pause checkpoint before returning the task", async () => {
    const role = await prisma.employeeRole.create({ data: { companyId, key: "checkpoint-role", title: "Checkpoint role" } });
    const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Checkpoint worker" } });
    const task = await prisma.task.create({ data: { companyId, title: "Pause safely", assigneeId: employee.id, status: "QUEUED" } });
    const execution = await prisma.taskExecution.create({ data: { taskId: task.id, employeeId: employee.id, status: "QUEUED", checkpoint: checkpoint("queued") } });
    const { pauseTask } = await import("../src/modules/tasks/tasks.service.js");
    await pauseTask(companyId, task.id);
    const persisted = await prisma.taskExecution.findUniqueOrThrow({ where: { id: execution.id } });
    expect(readCheckpoint(persisted.checkpoint)).toMatchObject({ stage: "paused", reason: "manual_pause" });
  });

  it("creates ordered tenant events and redacts secret-like payload fields", async () => {
    const first = await recordExecutionEvent({ companyId, type: "agent.execution.started", payload: { label: "started", apiKey: "must-not-persist" } });
    const second = await recordExecutionEvent({ companyId, type: "agent.execution.completed", payload: { token: "must-not-persist", count: 1, error: "upstream rejected Authorization: Bearer abcdefghijklmnop and sk-secretvalue123" } });
    expect(second.sequence).toBe(first.sequence + 1);
    expect(first.payload).toMatchObject({ label: "started", apiKey: "[redacted]" });
    expect(second.payload).toMatchObject({ token: "[redacted]", count: 1 });
    expect(JSON.stringify(second.payload)).not.toContain("abcdefghijklmnop");
    expect(JSON.stringify(second.payload)).not.toContain("secretvalue123");
  });

  it("deduplicates a retried execution stage without consuming another sequence", async () => {
    const input = { companyId, executionId: "ckd3w5fy00000w00g0x000000", type: "agent.execution.failed" as const, payload: { error: "bounded" } };
    const first = await recordExecutionEvent(input);
    const retry = await recordExecutionEvent(input);
    expect(retry.id).toBe(first.id);
    expect(retry.sequence).toBe(first.sequence);
    expect(await prisma.agentExecutionEvent.count({ where: { companyId, executionId: input.executionId, type: input.type } })).toBe(1);
  });

  it("deduplicates concurrent retries instead of leaking a unique-index failure", async () => {
    const input = { companyId, executionId: "ckd3w5fy00000w00g0x000001", type: "agent.tool.completed" as const, payload: { tool: "report.write" } };
    const events = await Promise.all(Array.from({ length: 8 }, () => recordExecutionEvent(input)));
    expect(new Set(events.map(event => event.id))).toHaveLength(1);
    expect(await prisma.agentExecutionEvent.count({ where: { companyId, dedupKey: `${input.executionId}:${input.type}` } })).toBe(1);
  });

  it("prunes only execution evidence older than the configured retention window", async () => {
    const old = await recordExecutionEvent({ companyId, type: "agent.activity.started", payload: { retention: "test" } });
    await prisma.agentExecutionEvent.update({ where: { id: old.id }, data: { createdAt: new Date("2000-01-01T00:00:00.000Z") } });
    await pruneExecutionEvents(new Date("2030-01-01T00:00:00.000Z"));
    expect(await prisma.agentExecutionEvent.findUnique({ where: { id: old.id } })).toBeNull();
  });
});
