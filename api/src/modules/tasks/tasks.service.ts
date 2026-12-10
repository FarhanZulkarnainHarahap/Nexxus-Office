import { prisma, Prisma, type TaskStatus } from "../../lib/prisma.js";
import { enqueueTask, removeTaskJob } from "../../queues/index.js";
import { publishEvent } from "../../sockets/events.js";
import { recordActivity } from "../activity/activity.service.js";
import { badRequest, conflict, notFound } from "../../utils/errors.js";
import { checkpoint, readCheckpoint } from "../../ai/runtime/checkpoints.js";
import { recordExecutionEvent } from "../../ai/runtime/execution-events.js";
import { clarificationForm, formSchema, validateFormSubmission } from "../../ai/runtime/forms.js";
import { resumePausedOperations, resumeWaitingOperation, setTaskOperationsState } from "../../ai/runtime/operation-graph.js";

export const taskInclude = {
  assignee: { select: { id: true, name: true, accentColor: true, avatarUrl: true, role: { select: { title: true, key: true } } } },
  project: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;

export async function getTaskOrThrow(companyId: string, id: string) {
  const task = await prisma.task.findFirst({ where: { id, companyId }, include: taskInclude });
  if (!task) throw notFound("Task");
  return task;
}

/** Allowed manual transitions; everything else is driven by the worker. */
const transitions: Record<string, TaskStatus[]> = {
  start: ["PENDING", "FAILED", "CANCELLED", "WAITING_INPUT"],
  pause: ["QUEUED", "RUNNING", "PLANNING"],
  resume: ["PAUSED"],
  cancel: ["PENDING", "QUEUED", "PLANNING", "RUNNING", "WAITING_INPUT", "WAITING_APPROVAL", "PAUSED"],
};

export async function setStatus(companyId: string, taskId: string, status: TaskStatus, extra: Prisma.TaskUpdateInput = {}) {
  const task = await prisma.task.update({ where: { id: taskId }, data: { status, ...extra }, include: taskInclude });
  await publishEvent(companyId, "task:updated", task);
  return task;
}

export async function startTask(companyId: string, taskId: string, action: "start" | "resume" = "start") {
  const task = await getTaskOrThrow(companyId, taskId);
  if (!transitions[action]!.includes(task.status)) throw conflict(`Cannot ${action} a task in status ${task.status}`);
  if (!task.assigneeId) throw badRequest("Assign the task to an employee before starting it");
  if (action === "resume") await resumePausedOperations(companyId, taskId);

  const unmet = await prisma.taskDependency.count({ where: { taskId, dependsOn: { status: { not: "COMPLETED" } } } });
  if (unmet > 0) throw conflict(`Task has ${unmet} unfinished dependencies`);

  const attempt = (await prisma.taskExecution.count({ where: { taskId } })) + 1;
  const previousExecution = action === "resume"
    ? await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { startedAt: "desc" } })
    : null;
  const previousCheckpoint = readCheckpoint(previousExecution?.checkpoint);
  const execution = await prisma.taskExecution.create({ data: {
    taskId, employeeId: task.assigneeId, attempt, status: "QUEUED", jobId: undefined,
    checkpoint: checkpoint("queued", previousExecution ? { resumeFromExecutionId: previousExecution.id, reason: previousCheckpoint?.stage === "paused" ? "manual_resume" : "resume" } : {}),
  } });
  // Mark QUEUED *before* enqueueing: a fast worker must never observe the previous status.
  const previous = task.status;
  const updated = await setStatus(companyId, taskId, "QUEUED", { error: null });
  try {
    const delay = (task as unknown as { scheduledFor: Date | null }).scheduledFor ? new Date((task as unknown as { scheduledFor: Date }).scheduledFor).getTime() - Date.now() : 0;
    await enqueueTask({ taskId, executionId: execution.id }, delay);
    if (delay > 0) await prisma.taskLog.create({ data: { taskId, message: `Scheduled to start at ${(task as unknown as { scheduledFor: Date }).scheduledFor.toISOString()}` } });
  } catch (err) {
    await prisma.taskExecution.update({ where: { id: execution.id }, data: { status: "FAILED", error: "queue unavailable", finishedAt: new Date() } });
    await setStatus(companyId, taskId, previous);
    throw err;
  }
  await prisma.taskExecution.update({ where: { id: execution.id }, data: { jobId: execution.id } });
  await publishEvent(companyId, "task:queued", { taskId, executionId: execution.id });
  await recordExecutionEvent({ companyId, type: action === "resume" ? "agent.execution.resumed" : "agent.execution.started", employeeId: task.assigneeId, taskId, executionId: execution.id, payload: { stage: "queued", action } });
  await prisma.taskLog.create({ data: { taskId, message: `Queued (attempt ${attempt})` } });
  return updated;
}

export async function pauseTask(companyId: string, taskId: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (!transitions.pause!.includes(task.status)) throw conflict(`Cannot pause a task in status ${task.status}`);
  const exec = await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { attempt: "desc" } });
  if (exec) await removeTaskJob(exec.id);
  await setTaskOperationsState(companyId, taskId, "pause");
  if (exec) await prisma.taskExecution.update({ where: { id: exec.id }, data: { checkpoint: checkpoint("paused", { reason: "manual_pause" }) } });
  if (exec) await recordExecutionEvent({ companyId, type: "agent.execution.paused", employeeId: task.assigneeId ?? undefined, taskId, executionId: exec.id, payload: { reason: "manual_pause" } });
  await prisma.taskLog.create({ data: { taskId, message: "Paused by user" } });
  // A running worker observes PAUSED on its next status poll and aborts the provider call.
  return setStatus(companyId, taskId, "PAUSED");
}

export async function cancelTask(companyId: string, taskId: string, userId: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (!transitions.cancel!.includes(task.status)) throw conflict(`Cannot cancel a task in status ${task.status}`);
  const exec = await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { attempt: "desc" } });
  if (exec) await removeTaskJob(exec.id);
  await setTaskOperationsState(companyId, taskId, "cancel");
  if (exec) await prisma.taskExecution.update({ where: { id: exec.id }, data: { checkpoint: checkpoint("cancelled", { reason: "manual_cancel" }) } });
  if (exec) await recordExecutionEvent({ companyId, type: "agent.execution.cancelled", employeeId: task.assigneeId ?? undefined, taskId, executionId: exec.id, payload: { reason: "manual_cancel" } });
  await prisma.taskLog.create({ data: { taskId, message: "Cancelled by user" } });
  await prisma.auditLog.create({ data: { userId, action: "task.cancel", target: taskId } });
  return setStatus(companyId, taskId, "CANCELLED", { completedAt: new Date() });
}

export async function approveTask(companyId: string, taskId: string, userId: string, approved: boolean, note?: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (task.status !== "WAITING_APPROVAL") throw conflict("Task is not waiting for approval");
  const pending = await prisma.taskApproval.findFirst({ where: { taskId, status: "PENDING" }, orderBy: { createdAt: "desc" } });
  if (pending) {
    await prisma.taskApproval.update({
      where: { id: pending.id },
      data: { status: approved ? "APPROVED" : "REJECTED", decidedById: userId, decidedAt: new Date() },
    });
  }
  await prisma.taskLog.create({ data: { taskId, message: `${approved ? "Approved" : "Rejected"} by user${note ? `: ${note}` : ""}` } });
  await prisma.auditLog.create({ data: { userId, action: approved ? "task.approve" : "task.reject", target: taskId } });
  const updated = await setStatus(companyId, taskId, approved ? "COMPLETED" : "FAILED", {
    completedAt: new Date(),
    error: approved ? null : `Rejected by reviewer${note ? `: ${note}` : ""}`,
  });
  await recordActivity({
    companyId,
    kind: approved ? "approval.granted" : "approval.rejected",
    message: `${approved ? "Approved" : "Rejected"} deliverable for “${task.title}”`,
    employeeId: task.assigneeId,
    taskId,
  });
  return updated;
}

/** Internal re-queue (orchestration): bypasses manual transitions, keeps idempotency per execution. */
export async function requeueTask(companyId: string, taskId: string, reason: string) {
  const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
  const attempt = (await prisma.taskExecution.count({ where: { taskId } })) + 1;
  const execution = await prisma.taskExecution.create({ data: { taskId, employeeId: task.assigneeId, attempt, status: "QUEUED", jobId: undefined } });
  await setStatus(companyId, taskId, "QUEUED", { error: null });
  await enqueueTask({ taskId, executionId: execution.id });
  await prisma.taskExecution.update({ where: { id: execution.id }, data: { jobId: execution.id } });
  await prisma.taskLog.create({ data: { taskId, message: `Re-queued: ${reason}` } });
}

/** User answers an employee's clarification questions; the task resumes with the answers in context. */
export async function provideInput(companyId: string, taskId: string, userId: string, answer: string, resolvedInteractionId?: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (task.status !== "WAITING_INPUT") throw conflict("Task is not waiting for input");
  const pendingInteraction = await prisma.interactionRequest.findFirst({ where: { companyId, taskId, status: { in: ["PENDING", "DRAFT"] } }, select: { id: true } });
  if (pendingInteraction && pendingInteraction.id !== resolvedInteractionId) throw conflict("Submit the pending interaction form");
  const input = (task as unknown as { input: Record<string, unknown> | null }).input ?? {};
  const prev = typeof input.answers === "string" ? `${input.answers}\n\n` : "";
  await prisma.task.update({ where: { id: taskId }, data: { input: { ...input, answers: prev + answer, phase: input.phase === "blocked" ? "monitoring" : "plan" } } });
  await prisma.taskLog.create({ data: { taskId, message: "User provided input" } });
  await prisma.auditLog.create({ data: { userId, action: "task.input", target: taskId } });
  const operation = await prisma.executionOperation.findFirst({ where: { id: `${taskId}:agent.run`, companyId }, select: { id: true } });
  // Tasks created before operation checkpoints were introduced remain resumable.
  if (operation) await resumeWaitingOperation(companyId, taskId, "agent.run");
  if (input.phase === "blocked") {
    // escalated plan: retry the failed subtasks
    const failed = await prisma.task.findMany({ where: { parentId: taskId, status: "FAILED" }, select: { id: true } });
    await prisma.task.update({ where: { id: taskId }, data: { status: "RUNNING", error: null } });
    for (const f of failed) await startTask(companyId, f.id);
    return getTaskOrThrow(companyId, taskId);
  }
  return startTask(companyId, taskId, "start");
}

export async function createClarificationRequest(companyId: string, taskId: string, employeeId: string | null, questions: string[], operationId?: string) {
  const schema = clarificationForm(questions);
  return prisma.interactionRequest.create({ data: { companyId, taskId, employeeId, operationId, kind: "clarification", schema: schema as Prisma.InputJsonValue, expiresAt: new Date(Date.now() + 7 * 86_400_000) } });
}

export async function publishInteractionToChat(companyId: string, taskId: string, userId: string | null, employeeId: string, interactionId: string) {
  if (!userId) return null;
  let conversation = await prisma.conversation.findFirst({ where: { companyId, userId, employeeId } });
  conversation ??= await prisma.conversation.create({ data: { companyId, userId, employeeId, title: "Task requirements" } });
  const existing = await prisma.message.findFirst({ where: { conversationId: conversation.id, role: "assistant", taskId } });
  if (existing) return existing;
  const message = await prisma.message.create({ data: { conversationId: conversation.id, role: "assistant", taskId, content: "I need a few details before I can continue this task." } });
  await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
  const interaction = await prisma.interactionRequest.findFirst({ where: { id: interactionId, companyId, taskId } });
  await publishEvent(companyId, "chat:message", { ...message, interaction }, userId);
  return message;
}

export async function listInteractions(companyId: string, taskId: string) {
  await getTaskOrThrow(companyId, taskId);
  await prisma.interactionRequest.updateMany({ where: { companyId, taskId, status: { in: ["PENDING", "DRAFT"] }, expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  return prisma.interactionRequest.findMany({ where: { companyId, taskId }, orderBy: { createdAt: "asc" } });
}

async function interactionOrThrow(companyId: string, taskId: string, interactionId: string) {
  const interaction = await prisma.interactionRequest.findFirst({ where: { id: interactionId, taskId, companyId } });
  if (!interaction) throw notFound("Interaction request");
  if (interaction.expiresAt && interaction.expiresAt < new Date() && (interaction.status === "PENDING" || interaction.status === "DRAFT")) {
    await prisma.interactionRequest.update({ where: { id: interaction.id }, data: { status: "EXPIRED" } });
    throw conflict("Interaction request expired");
  }
  return interaction;
}

export async function saveInteractionDraft(companyId: string, taskId: string, interactionId: string, values: unknown, expectedVersion: number) {
  const interaction = await interactionOrThrow(companyId, taskId, interactionId);
  if (!(["PENDING", "DRAFT"] as const).includes(interaction.status as "PENDING" | "DRAFT")) throw conflict("Interaction is no longer editable");
  const schema = formSchema.parse(interaction.schema);
  const checked = validateFormSubmission(schema, values, true);
  if (!checked.ok) throw badRequest("Invalid form draft", checked.errors);
  const updated = await prisma.interactionRequest.updateMany({ where: { id: interaction.id, version: expectedVersion, status: { in: ["PENDING", "DRAFT"] } }, data: { status: "DRAFT", draft: checked.values as Prisma.InputJsonValue } });
  if (updated.count !== 1) throw conflict("Interaction version is stale");
  return prisma.interactionRequest.findUniqueOrThrow({ where: { id: interaction.id } });
}

export async function submitInteraction(companyId: string, taskId: string, interactionId: string, userId: string, values: unknown, expectedVersion: number) {
  const interaction = await interactionOrThrow(companyId, taskId, interactionId);
  if (!(["PENDING", "DRAFT"] as const).includes(interaction.status as "PENDING" | "DRAFT")) throw conflict("Interaction was already resolved");
  const schema = formSchema.parse(interaction.schema);
  const checked = validateFormSubmission(schema, values, false);
  if (!checked.ok) throw badRequest("Invalid form submission", checked.errors);

  // Every resource selector resolves against a tenant-owned catalog. Raw paths, model names and credentials are never accepted.
  const valuesFor = (kinds: string[]) => schema.fields.filter(field => kinds.includes(field.kind)).map(field => checked.values[field.id]).filter((value): value is string => typeof value === "string");
  const fileIds = valuesFor(["image", "video", "audio", "file", "spreadsheet", "asset"]);
  if (fileIds.length && await prisma.fileObject.count({ where: { id: { in: fileIds }, companyId } }) !== new Set(fileIds).size) throw badRequest("Unknown or unauthorized file reference");
  const integrationIds = valuesFor(["integration"]);
  if (integrationIds.length && await prisma.aIProvider.count({ where: { id: { in: integrationIds }, companyId, enabled: true } }) !== new Set(integrationIds).size) throw badRequest("Unknown or unauthorized integration reference");
  const modelIds = valuesFor(["model"]);
  if (modelIds.length && await prisma.aIModel.count({ where: { id: { in: modelIds }, provider: { companyId, enabled: true } } }) !== new Set(modelIds).size) throw badRequest("Unknown or unauthorized model reference");
  const workspaceIds = valuesFor(["workspace"]);
  if (workspaceIds.length) {
    const [projects, offices] = await Promise.all([prisma.project.findMany({ where: { id: { in: workspaceIds }, companyId }, select: { id: true } }), prisma.office.findMany({ where: { id: { in: workspaceIds }, companyId }, select: { id: true } })]);
    if (new Set([...projects, ...offices].map(item => item.id)).size !== new Set(workspaceIds).size) throw badRequest("Unknown or unauthorized workspace reference");
  }

  const claimed = await prisma.$transaction(async tx => {
    const updated = await tx.interactionRequest.updateMany({ where: { id: interaction.id, version: expectedVersion, status: { in: ["PENDING", "DRAFT"] } }, data: { status: "SUBMITTED", version: { increment: 1 }, response: checked.values as Prisma.InputJsonValue, draft: Prisma.DbNull, submittedById: userId, submittedAt: new Date() } });
    if (updated.count !== 1) return false;
    await tx.interactionResponseRevision.create({ data: { requestId: interaction.id, version: expectedVersion, response: checked.values as Prisma.InputJsonValue, submittedById: userId } });
    return true;
  });
  if (!claimed) throw conflict("Interaction was already resolved or its version is stale");
  await prisma.auditLog.create({ data: { userId, action: "interaction.submit", target: interaction.id } });
  const task = await getTaskOrThrow(companyId, taskId);
  const execution = await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { attempt: "desc" } });
  await recordExecutionEvent({ companyId, type: "agent.input.submitted", employeeId: task.assigneeId ?? undefined, taskId, executionId: execution?.id, dedupKey: `interaction:${interaction.id}:submitted`, payload: { interactionId: interaction.id, version: interaction.version } });
  const answer = schema.fields.filter(field => checked.values[field.id] !== undefined).map(field => `${field.label}: ${String(checked.values[field.id])}`).join("\n");
  try {
    return await provideInput(companyId, taskId, userId, answer, interaction.id);
  } catch (error) {
    // The durable response remains editable when queueing the resumed execution fails.
    await prisma.$transaction([
      prisma.interactionResponseRevision.deleteMany({ where: { requestId: interaction.id, version: expectedVersion } }),
      prisma.interactionRequest.updateMany({ where: { id: interaction.id, status: "SUBMITTED", version: expectedVersion + 1 }, data: { status: "DRAFT", version: expectedVersion, draft: checked.values as Prisma.InputJsonValue, response: Prisma.DbNull, submittedById: null, submittedAt: null } }),
    ]);
    throw error;
  }
}

export async function cancelInteraction(companyId: string, taskId: string, interactionId: string, userId: string) {
  const interaction = await interactionOrThrow(companyId, taskId, interactionId);
  if (!(["PENDING", "DRAFT"] as const).includes(interaction.status as "PENDING" | "DRAFT")) throw conflict("Interaction was already resolved");
  const result = await prisma.interactionRequest.update({ where: { id: interaction.id }, data: { status: "CANCELLED" } });
  await prisma.auditLog.create({ data: { userId, action: "interaction.cancel", target: interaction.id } });
  return result;
}
