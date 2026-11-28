import { prisma, type Prisma, type TaskStatus } from "../../lib/prisma.js";
import { enqueueTask, removeTaskJob } from "../../queues/index.js";
import { publishEvent } from "../../sockets/events.js";
import { recordActivity } from "../activity/activity.service.js";
import { badRequest, conflict, notFound } from "../../utils/errors.js";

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

  const unmet = await prisma.taskDependency.count({ where: { taskId, dependsOn: { status: { not: "COMPLETED" } } } });
  if (unmet > 0) throw conflict(`Task has ${unmet} unfinished dependencies`);

  const attempt = (await prisma.taskExecution.count({ where: { taskId } })) + 1;
  const execution = await prisma.taskExecution.create({ data: { taskId, employeeId: task.assigneeId, attempt, status: "QUEUED", jobId: undefined } });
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
  await prisma.taskLog.create({ data: { taskId, message: `Queued (attempt ${attempt})` } });
  return updated;
}

export async function pauseTask(companyId: string, taskId: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (!transitions.pause!.includes(task.status)) throw conflict(`Cannot pause a task in status ${task.status}`);
  const exec = await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { attempt: "desc" } });
  if (exec) await removeTaskJob(exec.id);
  await prisma.taskLog.create({ data: { taskId, message: "Paused by user" } });
  // A running worker observes PAUSED on its next status poll and aborts the provider call.
  return setStatus(companyId, taskId, "PAUSED");
}

export async function cancelTask(companyId: string, taskId: string, userId: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (!transitions.cancel!.includes(task.status)) throw conflict(`Cannot cancel a task in status ${task.status}`);
  const exec = await prisma.taskExecution.findFirst({ where: { taskId }, orderBy: { attempt: "desc" } });
  if (exec) await removeTaskJob(exec.id);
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
export async function provideInput(companyId: string, taskId: string, userId: string, answer: string) {
  const task = await getTaskOrThrow(companyId, taskId);
  if (task.status !== "WAITING_INPUT") throw conflict("Task is not waiting for input");
  const input = (task as unknown as { input: Record<string, unknown> | null }).input ?? {};
  const prev = typeof input.answers === "string" ? `${input.answers}\n\n` : "";
  await prisma.task.update({ where: { id: taskId }, data: { input: { ...input, answers: prev + answer, phase: input.phase === "blocked" ? "monitoring" : "plan" } } });
  await prisma.taskLog.create({ data: { taskId, message: "User provided input" } });
  await prisma.auditLog.create({ data: { userId, action: "task.input", target: taskId } });
  if (input.phase === "blocked") {
    // escalated plan: retry the failed subtasks
    const failed = await prisma.task.findMany({ where: { parentId: taskId, status: "FAILED" }, select: { id: true } });
    await prisma.task.update({ where: { id: taskId }, data: { status: "RUNNING", error: null } });
    for (const f of failed) await startTask(companyId, f.id);
    return getTaskOrThrow(companyId, taskId);
  }
  return startTask(companyId, taskId, "start");
}
