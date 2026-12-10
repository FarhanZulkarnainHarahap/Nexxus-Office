import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  claimNextOperation,
  completeOperation,
  ensureOperationGraph,
  reconcileExternalOperation,
  recoverInterruptedOperations,
  resumePausedOperations,
  resumeWaitingOperation,
  setTaskOperationsState,
  waitForOperationInput,
} from "../src/ai/runtime/operation-graph.js";

let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";
let otherCompanyId = "";

async function taskWithExecution(company = companyId) {
  const task = await prisma.task.create({ data: { companyId: company, title: `Operation ${crypto.randomUUID()}` } });
  const execution = await prisma.taskExecution.create({ data: { taskId: task.id, status: "QUEUED" } });
  return { task, execution };
}

describe("persistent operation graph", () => {
  beforeAll(async () => {
    ({ prisma } = await import("../src/lib/prisma.js"));
    companyId = (await prisma.company.create({ data: { name: `Operation graph ${crypto.randomUUID()}` } })).id;
    otherCompanyId = (await prisma.company.create({ data: { name: `Other tenant ${crypto.randomUUID()}` } })).id;
  });

  afterAll(async () => {
    if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
    if (otherCompanyId) await prisma.company.delete({ where: { id: otherCompanyId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("keeps stable identifiers and enforces dependencies across executions", async () => {
    const { task, execution } = await taskWithExecution();
    const definitions = [
      { key: "agent.run", kind: "agent.run", effect: "IDEMPOTENT" as const },
      { key: "task.finalize", kind: "task.finalize", effect: "IDEMPOTENT" as const, dependsOn: ["agent.run"] },
    ];
    const first = await ensureOperationGraph(companyId, task.id, execution.id, definitions);
    const retry = await prisma.taskExecution.create({ data: { taskId: task.id, status: "QUEUED" } });
    const second = await ensureOperationGraph(companyId, task.id, retry.id, definitions);
    expect(second.map(item => item.id)).toEqual(first.map(item => item.id));

    const claims = await Promise.all(Array.from({ length: 8 }, (_, index) => claimNextOperation(companyId, task.id, retry.id, `worker-${index}`)));
    const claimed = claims.filter(Boolean);
    expect(claimed).toHaveLength(1);
    expect(claimed[0]!.key).toBe("agent.run");
    await completeOperation(companyId, claimed[0]!, { value: "durable" });
    const finalize = await claimNextOperation(companyId, task.id, retry.id, "finalizer");
    expect(finalize?.key).toBe("task.finalize");
  });

  it("recovers safe work after a crash and requires reconciliation for uncertain external writes", async () => {
    const safe = await taskWithExecution();
    await ensureOperationGraph(companyId, safe.task.id, safe.execution.id, [{ key: "safe.write", kind: "safe.write", effect: "IDEMPOTENT" }]);
    const safeClaim = await claimNextOperation(companyId, safe.task.id, safe.execution.id, "crashed", 1);
    expect(safeClaim).not.toBeNull();

    const external = await taskWithExecution();
    await ensureOperationGraph(companyId, external.task.id, external.execution.id, [{ key: "external.write", kind: "external.write", effect: "EXTERNAL" }]);
    const externalClaim = await claimNextOperation(companyId, external.task.id, external.execution.id, "crashed", 1);
    expect(externalClaim).not.toBeNull();
    const future = new Date(Date.now() + 10);
    const recovered = await recoverInterruptedOperations(future);
    expect(recovered.safe).toBeGreaterThanOrEqual(1);
    expect(recovered.reconcileRequired).toBeGreaterThanOrEqual(1);
    expect((await prisma.executionOperation.findUniqueOrThrow({ where: { id: externalClaim!.id } })).status).toBe("RECONCILE_REQUIRED");
    expect(await claimNextOperation(companyId, external.task.id, external.execution.id, "must-not-retry")).toBeNull();
    await reconcileExternalOperation(companyId, externalClaim!.id, { status: "not_applied" });
    expect((await claimNextOperation(companyId, external.task.id, external.execution.id, "reconciled"))?.key).toBe("external.write");
  });

  it("persists input waits, pause/resume, cancellation, and tenant isolation", async () => {
    const { task, execution } = await taskWithExecution();
    await ensureOperationGraph(companyId, task.id, execution.id, [{ key: "agent.run", kind: "agent.run" }]);
    const claim = await claimNextOperation(companyId, task.id, execution.id, "worker");
    await waitForOperationInput(companyId, claim!, { questions: ["Need asset"] });
    await expect(resumeWaitingOperation(otherCompanyId, task.id, "agent.run")).rejects.toThrow("stale or unavailable");
    await resumeWaitingOperation(companyId, task.id, "agent.run");
    await setTaskOperationsState(companyId, task.id, "pause");
    expect((await prisma.executionOperation.findUniqueOrThrow({ where: { id: claim!.id } })).status).toBe("PAUSED");
    await resumePausedOperations(companyId, task.id);
    await setTaskOperationsState(companyId, task.id, "cancel");
    expect((await prisma.executionOperation.findUniqueOrThrow({ where: { id: claim!.id } })).status).toBe("CANCELLED");
  });
});
