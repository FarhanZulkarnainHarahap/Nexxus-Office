import { prisma, type Prisma } from "../../lib/prisma.js";
import { publishEvent } from "../../sockets/events.js";
import { env } from "../../config/env.js";

export const agentEventTypes = [
  "agent.execution.started", "agent.execution.paused", "agent.execution.resumed", "agent.execution.completed", "agent.execution.failed", "agent.execution.cancelled",
  "agent.activity.started", "agent.activity.updated", "agent.activity.completed", "agent.message.delta", "agent.message.completed", "agent.plan.created", "agent.plan.updated",
  "agent.model.selected", "agent.model.fallback", "agent.tool.started", "agent.tool.completed", "agent.tool.failed", "agent.command.output", "agent.file.changed",
  "agent.test.started", "agent.test.completed", "agent.error.detected", "agent.repair.started", "agent.repair.completed", "agent.task.delegated", "agent.task.blocked",
  "agent.collaboration.requested", "agent.input.requested", "agent.input.submitted", "agent.approval.requested", "agent.approval.resolved",
  "agent.image.generation.started", "agent.image.generation.completed", "agent.video.generation.started", "agent.video.generation.completed", "agent.video.render.started", "agent.video.render.completed",
  "agent.data.batch.started", "agent.data.batch.completed", "agent.research.started", "agent.research.completed", "agent.document.created", "agent.blender.started", "agent.blender.completed", "agent.validation.completed", "agent.artifact.created", "agent.progress.updated",
] as const;
export type AgentEventType = typeof agentEventTypes[number];

const SECRET_KEY = /(?:api[_-]?key|authorization|password|secret|token|credential)/i;
const SECRET_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g,
  /\b(?:api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+/gi,
];
let nextRetentionSweepAt = 0;
function sanitizeString(value: string) {
  let result = value.slice(0, 2000);
  for (const pattern of SECRET_VALUE_PATTERNS) result = result.replace(pattern, "[redacted]");
  return result;
}
function sanitize(value: unknown, depth = 0): Prisma.InputJsonValue {
  if (depth > 6) return "[truncated]";
  if (value === null) return "[null]";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return typeof value === "string" ? sanitizeString(value) : value;
  if (Array.isArray(value)) return value.slice(0, 100).map(item => sanitize(item, depth + 1));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).slice(0, 100).map(([key, item]) => [key, SECRET_KEY.test(key) ? "[redacted]" : sanitize(item, depth + 1)])) as Prisma.InputJsonValue;
  return sanitizeString(String(value));
}

export async function recordExecutionEvent(input: { companyId: string; type: AgentEventType; employeeId?: string; taskId?: string; executionId?: string; visibility?: "company" | "private"; dedupKey?: string; payload?: unknown }) {
  const dedupKey = input.dedupKey ?? (input.executionId ? `${input.executionId}:${input.type}` : undefined);
  const result = await prisma.$transaction(async tx => {
    // Serialize writers per tenant before checking the unique key. Without this lock two retries
    // can both observe absence and one fails the unique index instead of returning the first row.
    await tx.company.update({ where: { id: input.companyId }, data: { eventSequence: { increment: 0 } }, select: { id: true } });
    if (dedupKey) {
      const existing = await tx.agentExecutionEvent.findFirst({ where: { companyId: input.companyId, dedupKey } });
      if (existing) return { event: existing, created: false };
    }
    const company = await tx.company.update({ where: { id: input.companyId }, data: { eventSequence: { increment: 1 } }, select: { eventSequence: true } });
    const event = await tx.agentExecutionEvent.create({ data: { ...input, dedupKey, sequence: company.eventSequence, payload: sanitize(input.payload ?? {}) } });
    return { event, created: true };
  });
  if (result.created) await publishEvent(input.companyId, "agent:execution", result.event);
  if (Date.now() >= nextRetentionSweepAt) {
    nextRetentionSweepAt = Date.now() + 60 * 60_000;
    void pruneExecutionEvents().catch(() => undefined);
  }
  return result.event;
}

/** Called opportunistically and bounded to once per process hour; events are audit evidence, not permanent logs. */
export async function pruneExecutionEvents(now = new Date()) {
  const before = new Date(now.getTime() - env.EXECUTION_EVENT_RETENTION_DAYS * 24 * 60 * 60_000);
  return prisma.agentExecutionEvent.deleteMany({ where: { createdAt: { lt: before } } });
}

export { sanitize as sanitizeEventPayload };
