import crypto from "node:crypto";
import { prisma, Prisma, type ExecutionOperation, type OperationEffect } from "../../lib/prisma.js";

export type OperationDefinition = {
  key: string;
  kind: string;
  dependsOn?: string[];
  effect?: OperationEffect;
  maxAttempts?: number;
  timeoutMs?: number;
  input?: unknown;
};

const KEY = /^[a-z][a-z0-9_.-]{0,99}$/;
const boundedJson = (value: unknown): Prisma.InputJsonValue => {
  const encoded = JSON.stringify(value ?? {});
  if (Buffer.byteLength(encoded) > 256_000) throw new Error("Operation data exceeds 256KB");
  return JSON.parse(encoded) as Prisma.InputJsonValue;
};
export const operationId = (taskId: string, key: string) => `${taskId}:${key}`;

/** Creates the graph once. Definitions are server-owned and stable across retries/resumes. */
export async function ensureOperationGraph(companyId: string, taskId: string, executionId: string, definitions: OperationDefinition[]) {
  if (!definitions.length || definitions.length > 100) throw new Error("Operation graph must contain 1-100 operations");
  const keys = new Set(definitions.map(definition => definition.key));
  for (const definition of definitions) {
    if (!KEY.test(definition.key) || !KEY.test(definition.kind)) throw new Error("Invalid operation identifier");
    if (definition.dependsOn?.some(key => !keys.has(key) || key === definition.key)) throw new Error("Invalid operation dependency");
  }
  return prisma.$transaction(async tx => {
    const task = await tx.task.findFirst({ where: { id: taskId, companyId }, select: { id: true } });
    if (!task) throw new Error("Operation graph tenant mismatch");
    for (const definition of definitions) {
      const id = operationId(taskId, definition.key);
      await tx.executionOperation.upsert({
        where: { id },
        create: {
          id, companyId, taskId, executionId, key: definition.key, kind: definition.kind,
          effect: definition.effect ?? "NONE", maxAttempts: definition.maxAttempts ?? 3,
          timeoutMs: definition.timeoutMs,
          idempotencyKey: `${taskId}:${definition.key}`, input: boundedJson(definition.input),
        },
        update: { executionId },
      });
    }
    for (const definition of definitions) for (const dependency of definition.dependsOn ?? []) {
      await tx.operationDependency.upsert({
        where: { operationId_dependsOnId: { operationId: operationId(taskId, definition.key), dependsOnId: operationId(taskId, dependency) } },
        create: { operationId: operationId(taskId, definition.key), dependsOnId: operationId(taskId, dependency) }, update: {},
      });
    }
    return tx.executionOperation.findMany({ where: { taskId, companyId }, orderBy: { createdAt: "asc" }, include: { dependencies: true } });
  });
}

export type ClaimedOperation = ExecutionOperation & { leaseToken: string };

/** Atomically leases the next dependency-ready operation. Expired external writes require reconciliation. */
export async function claimNextOperation(companyId: string, taskId: string, executionId: string, workerId: string, leaseMs = 60_000): Promise<ClaimedOperation | null> {
  const now = new Date();
  await prisma.executionOperation.updateMany({ where: { companyId, taskId, status: "RUNNING", leaseUntil: { lt: now }, effect: "EXTERNAL" }, data: { status: "RECONCILE_REQUIRED", leaseOwner: null, leaseUntil: null, error: "Worker lease expired during an external operation; reconcile before retry" } });
  await prisma.executionOperation.updateMany({ where: { companyId, taskId, status: "RUNNING", leaseUntil: { lt: now }, effect: { in: ["NONE", "IDEMPOTENT"] } }, data: { status: "PENDING", leaseOwner: null, leaseUntil: null, error: "Recovered expired worker lease" } });
  const candidates = await prisma.executionOperation.findMany({
    where: { companyId, taskId, status: "PENDING", dependencies: { every: { dependsOn: { status: "SUCCEEDED" } } } },
    orderBy: { createdAt: "asc" }, take: 10,
  });
  for (const candidate of candidates) {
    if (candidate.attempt >= candidate.maxAttempts) {
      await prisma.executionOperation.updateMany({ where: { id: candidate.id, companyId, status: "PENDING" }, data: { status: "FAILED", error: "Operation retry limit exceeded" } });
      continue;
    }
    const leaseToken = `${workerId}:${crypto.randomUUID()}`;
    const claimed = await prisma.executionOperation.updateMany({ where: { id: candidate.id, companyId, status: "PENDING", attempt: candidate.attempt }, data: { status: "RUNNING", executionId, attempt: { increment: 1 }, leaseOwner: leaseToken, leaseUntil: new Date(now.getTime() + leaseMs), timeoutAt: candidate.timeoutMs ? new Date(now.getTime() + candidate.timeoutMs) : null, error: null } });
    if (claimed.count === 1) return { ...(await prisma.executionOperation.findUniqueOrThrow({ where: { id: candidate.id } })), leaseToken };
  }
  return null;
}

async function finish(companyId: string, operation: ClaimedOperation, data: Prisma.ExecutionOperationUpdateManyMutationInput) {
  const updated = await prisma.executionOperation.updateMany({ where: { id: operation.id, companyId, status: "RUNNING", leaseOwner: operation.leaseToken }, data: { ...data, leaseOwner: null, leaseUntil: null, timeoutAt: null } });
  if (updated.count !== 1) throw new Error("Operation lease was lost");
  return prisma.executionOperation.findUniqueOrThrow({ where: { id: operation.id } });
}

export const completeOperation = (companyId: string, operation: ClaimedOperation, result: unknown) => finish(companyId, operation, { status: "SUCCEEDED", result: boundedJson(result), completedAt: new Date(), error: null });
export const waitForOperationInput = (companyId: string, operation: ClaimedOperation, result: unknown) => finish(companyId, operation, { status: "WAITING_INPUT", result: boundedJson(result), error: null });
export async function failOperation(companyId: string, operation: ClaimedOperation, error: unknown, retryable: boolean) {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 2000);
  const retry = retryable && operation.effect !== "EXTERNAL" && operation.attempt < operation.maxAttempts;
  return finish(companyId, operation, { status: retry ? "PENDING" : operation.effect === "EXTERNAL" ? "RECONCILE_REQUIRED" : "FAILED", error: message });
}

export async function resumeWaitingOperation(companyId: string, taskId: string, operationKey: string) {
  const updated = await prisma.executionOperation.updateMany({ where: { id: operationId(taskId, operationKey), companyId, status: "WAITING_INPUT" }, data: { status: "PENDING", result: Prisma.DbNull, error: null } });
  if (updated.count !== 1) throw new Error("Waiting operation is stale or unavailable");
}

export async function setTaskOperationsState(companyId: string, taskId: string, action: "pause" | "cancel") {
  if (action === "pause") return prisma.executionOperation.updateMany({ where: { companyId, taskId, status: { in: ["PENDING", "RUNNING"] } }, data: { status: "PAUSED", leaseOwner: null, leaseUntil: null } });
  return prisma.executionOperation.updateMany({ where: { companyId, taskId, status: { in: ["PENDING", "RUNNING", "PAUSED", "WAITING_INPUT", "WAITING_APPROVAL"] } }, data: { status: "CANCELLED", leaseOwner: null, leaseUntil: null } });
}

export async function resumePausedOperations(companyId: string, taskId: string) {
  return prisma.executionOperation.updateMany({ where: { companyId, taskId, status: "PAUSED" }, data: { status: "PENDING", timeoutAt: null, error: null } });
}

export async function reconcileExternalOperation(companyId: string, operationIdValue: string, outcome: { status: "succeeded"; result: unknown } | { status: "not_applied" }) {
  const operation = await prisma.executionOperation.findFirst({ where: { id: operationIdValue, companyId, status: "RECONCILE_REQUIRED", effect: "EXTERNAL" } });
  if (!operation) throw new Error("External operation is not awaiting reconciliation");
  return prisma.executionOperation.update({ where: { id: operation.id }, data: outcome.status === "succeeded" ? { status: "SUCCEEDED", result: boundedJson(outcome.result), completedAt: new Date(), timeoutAt: null, error: null } : { status: "PENDING", timeoutAt: null, error: "Reconciliation confirmed previous write was not applied" } });
}

export async function recoverInterruptedOperations(now = new Date()) {
  const external = await prisma.executionOperation.updateMany({ where: { status: "RUNNING", leaseUntil: { lt: now }, effect: "EXTERNAL" }, data: { status: "RECONCILE_REQUIRED", leaseOwner: null, leaseUntil: null, error: "Worker stopped during external write" } });
  const safe = await prisma.executionOperation.updateMany({ where: { status: "RUNNING", leaseUntil: { lt: now }, effect: { in: ["NONE", "IDEMPOTENT"] } }, data: { status: "PENDING", leaseOwner: null, leaseUntil: null, error: "Recovered after worker restart" } });
  return { safe: safe.count, reconcileRequired: external.count };
}
