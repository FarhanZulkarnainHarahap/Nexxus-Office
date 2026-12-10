import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import { prisma, type TaskStatus, type Prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import { publishEvent } from "../sockets/events.js";
import { getEmployeeProvider } from "../ai/providers/registry.js";
import { ProviderError } from "../ai/providers/types.js";
import { workingActivity } from "../ai/agents/activity-map.js";
import { runEmployeeTask, runOutputSchema, type RunOutput } from "../ai/agents/runner.js";
import { onTaskFinished } from "../ai/orchestration/pm.js";
import { ToolError } from "../ai/tools/index.js";
import { recordActivity } from "../modules/activity/activity.service.js";
import { taskInclude } from "../modules/tasks/tasks.service.js";
import { setEmployeeState } from "./employee-state.js";
import { deadLetter, type TaskJob } from "../queues/index.js";
import { checkpoint } from "../ai/runtime/checkpoints.js";
import { recordExecutionEvent } from "../ai/runtime/execution-events.js";
import { createClarificationRequest, publishInteractionToChat } from "../modules/tasks/tasks.service.js";
import { claimNextOperation, completeOperation, ensureOperationGraph, failOperation, waitForOperationInput, type ClaimedOperation } from "../ai/runtime/operation-graph.js";

const TASK_TIMEOUT_MS = Number(process.env.TASK_TIMEOUT_MS ?? 15 * 60_000);
const log = (taskId: string, message: string, level = "info", data?: object) => prisma.taskLog.create({ data: { taskId, message, level, data: data as Prisma.InputJsonValue } });

/** Today's token usage vs. the company's optional daily budget. */
async function budgetLeft(companyId: string) {
  const c = await prisma.company.findUnique({ where: { id: companyId } });
  const budget = ((c?.settings ?? {}) as { ai?: { dailyTokenBudget?: number } }).ai?.dailyTokenBudget;
  if (!budget) return Infinity;
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const used = await prisma.taskExecution.aggregate({ where: { task: { companyId }, startedAt: { gte: since } }, _sum: { inputTokens: true, outputTokens: true } });
  return budget - (used._sum.inputTokens ?? 0) - (used._sum.outputTokens ?? 0);
}

export function perCallOutputLimit(settings: unknown, remainingDailyTokens: number) {
  const configured = (settings as { ai?: { maxOutputTokensPerCall?: unknown } } | null)?.ai?.maxOutputTokensPerCall;
  const cap = typeof configured === "number" && Number.isInteger(configured) ? configured : 4096;
  // A daily budget also becomes a hard per-call ceiling, preventing one task from overspending it.
  return Math.max(1, Math.min(cap, Number.isFinite(remainingDailyTokens) ? Math.floor(remainingDailyTokens) : cap));
}

/**
 * Executes one task attempt: role runner (real tools + model) → real deliverable files.
 * Status, logs and deliverables reflect what actually happened; nothing is fabricated.
 */
export async function processTask(job: Job<TaskJob>) {
  const { taskId, executionId } = job.data;
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: { assignee: { include: { role: true, company: true } }, project: true } });
  if (!task) throw new UnrecoverableError("task no longer exists");
  if (!(task.status === "QUEUED" || (task.status === "RUNNING" && job.attemptsMade > 0))) {
    logger.info({ taskId, status: task.status }, "skipping job; task not runnable");
    return { skipped: true };
  }
  const employee = task.assignee;
  if (!employee) throw new UnrecoverableError("task has no assignee");
  const companyId = task.companyId;
  const provider = await getEmployeeProvider(employee.companyId, employee.providerId);
  await ensureOperationGraph(companyId, taskId, executionId, [
    { key: "agent.run", kind: "agent.run", effect: "IDEMPOTENT", maxAttempts: 3, timeoutMs: TASK_TIMEOUT_MS },
    { key: "task.finalize", kind: "task.finalize", effect: "IDEMPOTENT", maxAttempts: 3, dependsOn: ["agent.run"] },
  ]);

  const emit = async (status: TaskStatus, extra: Prisma.TaskUpdateInput = {}) => {
    const t = await prisma.task.update({ where: { id: taskId }, data: { status, ...extra }, include: taskInclude });
    await publishEvent(companyId, "task:updated", t);
    return t;
  };

  await prisma.taskExecution.update({ where: { id: executionId }, data: { status: "RUNNING", attempt: job.attemptsMade + 1, provider: provider.id, checkpoint: checkpoint("running", { provider: provider.id }) } });
  await recordExecutionEvent({ companyId, type: "agent.model.selected", employeeId: employee.id, taskId, executionId, payload: { provider: provider.id } });
  const planning = task.kind === "project_plan";
  await emit(planning ? "PLANNING" : "RUNNING", { startedAt: task.startedAt ?? new Date(), error: null });
  await publishEvent(companyId, "task:started", { taskId, employeeId: employee.id });
  const act = planning ? { activity: "meeting", label: "Planning project" } : workingActivity(employee.role.key, task.kind);
  await setEmployeeState(companyId, employee.id, { status: "WORKING", activity: act.activity, activityLabel: act.label, currentTaskId: taskId, position: employee.workstationId ? { objectId: employee.workstationId, point: 0, activity: act.activity } : undefined });
  await log(taskId, `${employee.name} started (provider: ${provider.name}, attempt ${job.attemptsMade + 1})`);
  await recordActivity({ companyId, kind: "task.started", message: `${employee.name} started “${task.title}”`, employeeId: employee.id, taskId });

  // Pause/cancel polling + hard timeout abort the in-flight provider call.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(new Error("timeout")), TASK_TIMEOUT_MS);
  const poll = setInterval(async () => {
    const s = await prisma.task.findUnique({ where: { id: taskId }, select: { status: true } }).catch(() => null);
    if (s && (s.status === "CANCELLED" || s.status === "PAUSED")) abort.abort();
  }, 2000);

  const idle = () => setEmployeeState(companyId, employee.id, { status: "IDLE", activity: "idle", activityLabel: null, currentTaskId: null });
  try {
    if (!provider.configured()) throw new ProviderError("No AI provider is configured (set AI_PROVIDER_BASE_URL and AI_DEFAULT_MODEL)", "not_configured", false);
    const remainingTokens = await budgetLeft(companyId);
    if (remainingTokens <= 0) throw new ProviderError("Daily AI token budget exhausted (Company → AI settings)", "bad_request", false);
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { settings: true } });

    let lastProgress = 0;
    const persistedRun = await prisma.executionOperation.findUniqueOrThrow({ where: { id: `${taskId}:agent.run` } });
    let out: RunOutput;
    let runOperation: ClaimedOperation | null = null;
    if (persistedRun.status === "SUCCEEDED") {
      out = runOutputSchema.parse(persistedRun.result);
    } else {
      runOperation = await claimNextOperation(companyId, taskId, executionId, `task-worker:${job.id ?? executionId}`, TASK_TIMEOUT_MS);
      if (!runOperation || runOperation.key !== "agent.run") throw new ProviderError("No runnable agent operation is available", "upstream", true);
      const memories = (await prisma.employeeMemory.findMany({ where: { employeeId: employee.id }, orderBy: { createdAt: "desc" }, take: 5 })).map((m) => m.content);
      try {
        out = await runEmployeeTask({
      memories,
      task: { id: task.id, title: task.title, description: task.description, kind: task.kind, projectId: task.projectId, input: task.input, depth: task.depth, parentId: task.parentId },
      employee: { ...employee, companyName: employee.company.name },
      provider,
      maxTokens: perCallOutputLimit(company.settings, remainingTokens),
      signal: abort.signal,
      ctx: { companyId, taskId, projectId: task.projectId, employeeId: employee.id, roleKey: employee.role.key, log: (m, d) => log(taskId, m, "info", d) },
      onDelta: (chars) => {
        if (chars - lastProgress > 400) {
          lastProgress = chars;
          void publishEvent(companyId, "task:progress", { taskId, employeeId: employee.id, outputChars: chars });
        }
      },
        });
      } catch (error) {
        await failOperation(companyId, runOperation, error, !(error instanceof ToolError));
        throw error;
      }
    }
    await prisma.taskExecution.update({ where: { id: executionId }, data: { model: out.usage.model, inputTokens: out.usage.input, outputTokens: out.usage.output } });

    if (out.status === "input") {
      if (!runOperation) throw new ProviderError("Completed operation cannot request input again", "upstream", false);
      await waitForOperationInput(companyId, runOperation, out);
      const interaction = await createClarificationRequest(companyId, taskId, employee.id, out.questions, runOperation.id);
      await publishInteractionToChat(companyId, taskId, task.createdById, employee.id, interaction.id);
      await prisma.taskExecution.update({ where: { id: executionId }, data: { status: "WAITING_INPUT", finishedAt: new Date(), checkpoint: checkpoint("waiting_input", { provider: provider.id, model: out.usage.model, questionCount: out.questions.length }) } });
      await emit("WAITING_INPUT", { result: { questions: out.questions, interactionId: interaction.id } as Prisma.InputJsonValue });
      await log(taskId, `Waiting for user input: ${out.questions.join(" | ")}`);
      await publishEvent(companyId, "task:input-required", { taskId, questions: out.questions });
      await recordExecutionEvent({ companyId, type: "agent.input.requested", employeeId: employee.id, taskId, executionId, payload: { questionCount: out.questions.length } });
      await recordActivity({ companyId, kind: "task.input_required", message: `${employee.name} needs your input on “${task.title}”`, employeeId: employee.id, taskId });
      if (task.createdById) await prisma.notification.create({ data: { userId: task.createdById, kind: "input", title: `${employee.name} has questions`, body: out.questions.join("\n").slice(0, 900), link: `/tasks/${taskId}` } });
      await setEmployeeState(companyId, employee.id, { status: "WAITING_INPUT", activity: "waiting", activityLabel: "Waiting for your input", currentTaskId: taskId });
      return { waiting: true };
    }
    if (runOperation) await completeOperation(companyId, runOperation, out);
    if (out.status === "delegated") {
      const finalizeOperation = await claimNextOperation(companyId, taskId, executionId, `task-worker:${job.id ?? executionId}:finalize`, 60_000);
      if (!finalizeOperation || finalizeOperation.key !== "task.finalize") throw new ProviderError("Delegation finalization operation is unavailable", "upstream", true);
      await prisma.taskExecution.update({ where: { id: executionId }, data: { status: "COMPLETED", finishedAt: new Date(), checkpoint: checkpoint("completed", { provider: provider.id, model: out.usage.model }) } });
      await emit("RUNNING", { result: { summary: out.summary } as Prisma.InputJsonValue });
      await log(taskId, "Delegated to the team — monitoring subtasks");
      await completeOperation(companyId, finalizeOperation, { status: "delegated", summary: out.summary });
      await idle();
      return { delegated: true };
    }

    if (!out.files.length) throw new ProviderError("Runner produced no deliverable", "upstream", true);
    const finalizeOperation = await claimNextOperation(companyId, taskId, executionId, `task-worker:${job.id ?? executionId}:finalize`, 60_000);
    if (!finalizeOperation || finalizeOperation.key !== "task.finalize") {
      const finalized = await prisma.executionOperation.findUnique({ where: { id: `${taskId}:task.finalize` } });
      if (finalized?.status === "SUCCEEDED") return { ok: true, duplicate: true };
      throw new ProviderError("Task finalization operation is unavailable", "upstream", true);
    }
    for (const f of out.files) await prisma.taskDeliverable.upsert({ where: { id: `${finalizeOperation.id}:${f.id}` }, create: { id: `${finalizeOperation.id}:${f.id}`, taskId, name: f.name, mimeType: f.mimeType, fileId: f.id, sizeBytes: f.sizeBytes }, update: {} });
    // persistent memory: what this employee did (used as context in later tasks)
    await prisma.employeeMemory.upsert({ where: { id: `${finalizeOperation.id}:memory` }, create: { id: `${finalizeOperation.id}:memory`, employeeId: employee.id, kind: "task", projectId: task.projectId, content: `Completed “${task.title}”: ${out.summary.replace(/\s+/g, " ").slice(0, 300)} (files: ${out.files.map((f) => f.name).join(", ")})` }, update: {} });
    const done = !task.requiresApproval;
    await prisma.taskExecution.update({ where: { id: executionId }, data: { status: done ? "COMPLETED" : "WAITING_APPROVAL", finishedAt: new Date(), checkpoint: checkpoint(done ? "completed" : "waiting_approval", { provider: provider.id, model: out.usage.model, deliverableIds: out.files.map((f) => f.id) }) } });
    if (done) {
      await emit("COMPLETED", { completedAt: new Date(), result: { summary: out.summary, files: out.files.map((f) => f.id), model: out.usage.model } as Prisma.InputJsonValue });
      await publishEvent(companyId, "task:completed", { taskId, employeeId: employee.id });
      await recordExecutionEvent({ companyId, type: "agent.execution.completed", employeeId: employee.id, taskId, executionId, payload: { deliverableCount: out.files.length, model: out.usage.model } });
      await recordActivity({ companyId, kind: "task.completed", message: `${employee.name} completed “${task.title}” (${out.files.length} file${out.files.length > 1 ? "s" : ""})`, employeeId: employee.id, taskId });
      await idle();
      await onTaskFinished(companyId, taskId);
    } else {
      await prisma.taskApproval.upsert({ where: { id: `${finalizeOperation.id}:approval` }, create: { id: `${finalizeOperation.id}:approval`, taskId, reason: "Deliverable requires review before completion" }, update: {} });
      await emit("WAITING_APPROVAL", { result: { summary: out.summary, files: out.files.map((f) => f.id) } as Prisma.InputJsonValue });
      await publishEvent(companyId, "task:approval-required", { taskId, employeeId: employee.id });
      await recordExecutionEvent({ companyId, type: "agent.approval.requested", employeeId: employee.id, taskId, executionId, payload: { deliverableCount: out.files.length } });
      await recordActivity({ companyId, kind: "approval.requested", message: `${employee.name} submitted “${task.title}” for approval`, employeeId: employee.id, taskId });
      await setEmployeeState(companyId, employee.id, { status: "WAITING_APPROVAL", activity: "waiting", activityLabel: "Waiting for approval", currentTaskId: taskId });
    }
    await completeOperation(companyId, finalizeOperation, { status: done ? "completed" : "waiting_approval", deliverableIds: out.files.map(file => file.id) });
    return { ok: true };
  } catch (err) {
    const current = await prisma.task.findUnique({ where: { id: taskId }, select: { status: true } });
    if (current && (current.status === "CANCELLED" || current.status === "PAUSED")) {
      await prisma.taskExecution.update({ where: { id: executionId }, data: { status: current.status, finishedAt: new Date(), checkpoint: checkpoint(current.status === "CANCELLED" ? "cancelled" : "paused", { reason: "worker_observed_stop" }) } });
      await recordExecutionEvent({ companyId, type: current.status === "CANCELLED" ? "agent.execution.cancelled" : "agent.execution.paused", employeeId: employee.id, taskId, executionId, payload: { reason: "worker_observed_stop" } });
      await log(taskId, `Execution stopped (${current.status.toLowerCase()})`);
      await idle();
      return { stopped: current.status };
    }
    const timedOut = abort.signal.aborted && (abort.signal.reason as Error | undefined)?.message === "timeout";
    const pe = err instanceof ProviderError ? err : new ProviderError(timedOut ? `Execution timed out after ${Math.round(TASK_TIMEOUT_MS / 60000)} min` : err instanceof Error ? err.message : String(err), err instanceof ToolError ? "bad_request" : "upstream", !(err instanceof ToolError) && !timedOut);
    const finalAttempt = !pe.retryable || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await log(taskId, `Attempt ${job.attemptsMade + 1} failed: ${pe.message}`, "error", { code: pe.code });
    await prisma.taskExecution.update({ where: { id: executionId }, data: { error: pe.message, checkpoint: checkpoint("failed", { provider: provider.id, reason: pe.message }), ...(finalAttempt ? { status: "FAILED", finishedAt: new Date() } : {}) } });
    if (finalAttempt) {
      await emit("FAILED", { error: pe.message });
      await publishEvent(companyId, "task:failed", { taskId, employeeId: employee.id, error: pe.message });
      await recordExecutionEvent({ companyId, type: "agent.execution.failed", employeeId: employee.id, taskId, executionId, payload: { code: pe.code, error: pe.message } });
      await recordActivity({ companyId, kind: "task.failed", message: `“${task.title}” failed: ${pe.message}`, employeeId: employee.id, taskId });
      await idle();
      await deadLetter({ taskId, executionId, error: pe.message });
      await onTaskFinished(companyId, taskId);
      throw new UnrecoverableError(pe.message);
    }
    throw pe;
  } finally {
    clearInterval(poll);
    clearTimeout(timer);
  }
}
