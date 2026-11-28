/**
 * Project Manager orchestration (real multi-agent collaboration through persistent records).
 *
 *   project_plan task ──▶ PM asks questions (WAITING_INPUT)  ──user answers──▶ re-run
 *                    └──▶ PM creates subtasks with dependencies, assigns employees,
 *                         writes AgentCommunication records, starts unblocked tasks
 *   subtask completes ──▶ dependents released; when all subtasks are done the plan task is
 *                         re-queued in "review" phase
 *   review           ──▶ PM reads deliverables, requests ≤1 correction round, or writes the
 *                         consolidated report and completes the project
 *
 * Guards: max delegation depth, max subtasks per plan, one correction round, only the PM delegates.
 */
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { publishEvent } from "../../sockets/events.js";
import { chatJSON } from "../providers/json.js";
import { dataBlock, type RunInput, type RunOutput } from "../agents/runner.js";
import * as tools from "../tools/index.js";
import { recordActivity } from "../../modules/activity/activity.service.js";

type PlanInput = { phase?: "plan" | "monitoring" | "review" | "blocked"; answers?: string; round?: number; autoStart?: boolean };

const planSchema = z.object({
  summary: z.string().max(4000),
  questions: z.array(z.string().max(500)).max(5).default([]),
  tasks: z.array(z.object({
    key: z.string().max(40),
    title: z.string().max(200),
    description: z.string().max(4000),
    assigneeRole: z.string(),
    kind: z.enum(["code", "design", "data", "research", "test", "general"]).default("general"),
    dependsOn: z.array(z.string()).default([]),
    requiresApproval: z.boolean().default(false),
  })).max(30).default([]),
});

const reviewSchema = z.object({
  approved: z.boolean(),
  report: z.string(),
  corrections: z.array(z.object({ taskTitle: z.string(), assigneeRole: z.string(), instructions: z.string().max(3000) })).max(8).default([]),
});

async function limits(companyId: string) {
  const c = await prisma.company.findUnique({ where: { id: companyId } });
  const ai = ((c?.settings ?? {}) as { ai?: { maxDelegationDepth?: number; maxSubtasksPerPlan?: number } }).ai ?? {};
  return { maxDepth: ai.maxDelegationDepth ?? 2, maxSubtasks: ai.maxSubtasksPerPlan ?? 12 };
}

export async function runProjectManager(i: RunInput): Promise<RunOutput> {
  if (i.employee.role.key !== "project-manager") throw new Error("Only the Project Manager can plan or review projects");
  const input = (i.task.input ?? {}) as PlanInput;
  return input.phase === "review" ? review(i, input) : plan(i, input);
}

async function plan(i: RunInput, input: PlanInput): Promise<RunOutput> {
  const lim = await limits(i.ctx.companyId);
  if (i.task.depth >= lim.maxDepth) throw new Error(`Delegation depth limit (${lim.maxDepth}) reached — refusing to delegate further`);
  const team = await prisma.employee.findMany({ where: { companyId: i.ctx.companyId, isActive: true }, include: { role: true, skills: true } });
  const roster = team.filter((e) => e.id !== i.employee.id).map((e) => ({ role: e.role.key, title: e.role.title, name: e.name, skills: e.skills.map((s) => s.name) }));
  const files = await tools.inputFiles(i.ctx);
  const fileText: string[] = [];
  for (const f of files.slice(0, 6)) fileText.push(/\.(zip|png|jpe?g|glb)$/i.test(f.name) ? `[attached: ${f.name}]` : dataBlock(f.name, await tools.extractText(i.ctx, f, 8000)));
  const { data, result } = await chatJSON(
    i.provider,
    [
      { role: "system", content: `You are ${i.employee.name}, Project Manager. Plan real work for the team. Assign each task to exactly one role from the roster. Use dependsOn (task keys) for ordering. Ask clarifying questions ONLY if essential information is missing${input.answers ? " — the user has already answered your questions, so do not ask again unless critical" : ""}. At most ${lim.maxSubtasks} tasks.` },
      { role: "user", content: `Project request: ${i.task.title}\n\n${i.task.description}\n\n${input.answers ? `User answers:\n${input.answers}\n\n` : ""}Team roster: ${JSON.stringify(roster)}\n\n${fileText.join("\n\n")}\n\nReturn JSON {summary, questions[], tasks:[{key,title,description,assigneeRole,kind,dependsOn[],requiresApproval}]}` },
    ],
    planSchema,
    { model: i.employee.model ?? undefined, signal: i.signal },
  );
  const usage = { input: result.usage?.inputTokens ?? 0, output: result.usage?.outputTokens ?? 0, model: result.model };
  if (data.questions.length && !input.answers) {
    await i.ctx.log(`PM needs clarification: ${data.questions.length} question(s)`);
    return { status: "input", questions: data.questions, usage };
  }
  const tasksIn = data.tasks.slice(0, lim.maxSubtasks);
  if (!tasksIn.length) throw new Error("The plan contained no tasks");

  const byRole = new Map(team.map((e) => [e.role.key, e]));
  const created = new Map<string, string>();
  await prisma.$transaction(async (tx) => {
    for (const t of tasksIn) {
      const assignee = byRole.get(t.assigneeRole) ?? null;
      const row = await tx.task.create({
        data: {
          companyId: i.ctx.companyId, projectId: i.task.projectId, parentId: i.task.id, depth: i.task.depth + 1,
          title: t.title, description: t.description, kind: t.kind, assigneeId: assignee?.id, requiresApproval: t.requiresApproval,
          input: { autoStart: true, planKey: t.key } as Prisma.InputJsonValue,
        },
      });
      created.set(t.key, row.id);
      if (assignee) {
        await tx.agentCommunication.create({ data: { fromId: i.employee.id, toId: assignee.id, taskId: row.id, kind: "assignment", content: `${t.title}\n\n${t.description}` } });
      }
    }
    for (const t of tasksIn) for (const d of t.dependsOn) {
      const a = created.get(t.key), b = created.get(d);
      if (a && b && a !== b) await tx.taskDependency.create({ data: { taskId: a, dependsOnId: b } });
    }
    await tx.task.update({ where: { id: i.task.id }, data: { input: { ...input, phase: "monitoring" } as Prisma.InputJsonValue } });
    if (i.task.projectId) await tx.project.update({ where: { id: i.task.projectId }, data: { status: "ACTIVE" } });
  });
  const planDoc = await tools.writeReport(i.ctx, "project-plan", `# Project plan — ${i.task.title}\n\n${data.summary}\n\n| # | Task | Owner | Depends on |\n|---|---|---|---|\n${tasksIn.map((t, n) => `| ${n + 1} | ${t.title} | ${t.assigneeRole} | ${t.dependsOn.join(", ") || "—"} |`).join("\n")}`);
  await i.ctx.log(`PM delegated ${tasksIn.length} subtasks (plan: ${planDoc.name})`);
  await recordActivity({ companyId: i.ctx.companyId, kind: "agent.delegation", message: `${i.employee.name} planned “${i.task.title}” and assigned ${tasksIn.length} tasks`, employeeId: i.employee.id, taskId: i.task.id });
  await publishEvent(i.ctx.companyId, "employee:communication", { from: i.employee.id, taskId: i.task.id, count: tasksIn.length });
  await startReady(i.ctx.companyId, [...created.values()]);
  return { status: "delegated", summary: data.summary.slice(0, 400), usage };
}

async function review(i: RunInput, input: PlanInput): Promise<RunOutput> {
  const children = await prisma.task.findMany({ where: { parentId: i.task.id }, include: { assignee: { include: { role: true } }, files: true } });
  const parts: string[] = [];
  for (const c of children) {
    const texts: string[] = [];
    for (const f of c.files.filter((x) => x.kind === "deliverable").slice(0, 4)) texts.push(/\.(zip|xlsx|png|svg|glb)$/i.test(f.name) ? `[file ${f.name}, ${f.sizeBytes} bytes]` : dataBlock(f.name, await tools.extractText(i.ctx, f, 6000)));
    parts.push(`### ${c.title} (${c.assignee?.role.key ?? "unassigned"}, ${c.status})\n${texts.join("\n")}`);
  }
  const { data, result } = await chatJSON(
    i.provider,
    [
      { role: "system", content: `You are ${i.employee.name}, Project Manager, reviewing the team's deliverables against the request. Approve only if the requirements are met. Request at most targeted corrections.` },
      { role: "user", content: `Request: ${i.task.title}\n${i.task.description}\n\nDeliverables:\n${parts.join("\n\n")}\n\nReturn JSON {approved, report (markdown), corrections:[{taskTitle, assigneeRole, instructions}]}` },
    ],
    reviewSchema,
    { model: i.employee.model ?? undefined, signal: i.signal },
  );
  const usage = { input: result.usage?.inputTokens ?? 0, output: result.usage?.outputTokens ?? 0, model: result.model };
  const round = input.round ?? 0;
  if (!data.approved && data.corrections.length && round < 1) {
    const team = await prisma.employee.findMany({ where: { companyId: i.ctx.companyId, isActive: true }, include: { role: true } });
    const ids: string[] = [];
    for (const c of data.corrections) {
      const a = team.find((e) => e.role.key === c.assigneeRole);
      const t = await prisma.task.create({ data: { companyId: i.ctx.companyId, projectId: i.task.projectId, parentId: i.task.id, depth: i.task.depth + 1, title: `Correction: ${c.taskTitle}`.slice(0, 200), description: c.instructions, assigneeId: a?.id, input: { autoStart: true } } });
      if (a) await prisma.agentCommunication.create({ data: { fromId: i.employee.id, toId: a.id, taskId: t.id, kind: "correction", content: c.instructions } });
      ids.push(t.id);
    }
    await prisma.task.update({ where: { id: i.task.id }, data: { input: { ...input, phase: "monitoring", round: round + 1 } as Prisma.InputJsonValue } });
    await i.ctx.log(`PM requested ${ids.length} correction(s)`);
    await startReady(i.ctx.companyId, ids);
    return { status: "delegated", summary: `Requested ${ids.length} correction(s)`, usage };
  }
  const report = await tools.writeReport(i.ctx, "project-report", `# Project report — ${i.task.title}\n\n${data.report}`);
  if (i.task.projectId) await prisma.project.update({ where: { id: i.task.projectId }, data: { status: data.approved ? "COMPLETED" : "ON_HOLD" } });
  return { status: "done", summary: data.report.slice(0, 400), files: [report], usage };
}

/** Starts tasks whose prerequisites are all completed (autoStart tasks only). */
export async function startReady(companyId: string, ids: string[]) {
  const { startTask } = await import("../../modules/tasks/tasks.service.js");
  for (const id of ids) {
    const t = await prisma.task.findUnique({ where: { id }, include: { dependsOn: { include: { dependsOn: { select: { status: true } } } } } });
    if (!t || t.status !== "PENDING" || !(t.input as { autoStart?: boolean } | null)?.autoStart || !t.assigneeId) continue;
    if (t.dependsOn.every((d) => d.dependsOn.status === "COMPLETED")) await startTask(companyId, id).catch(() => undefined);
  }
}

/** Called by the worker whenever a task reaches a final state. */
export async function onTaskFinished(companyId: string, taskId: string) {
  const t = await prisma.task.findUnique({ where: { id: taskId }, include: { dependents: true, assignee: true } });
  if (!t) return;
  if (t.status === "COMPLETED") await startReady(companyId, t.dependents.map((d) => d.taskId));
  if (!t.parentId) return;
  const parent = await prisma.task.findUnique({ where: { id: t.parentId }, include: { assignee: true } });
  if (!parent || (parent.input as PlanInput | null)?.phase !== "monitoring") return;
  if (t.assignee && parent.assigneeId) {
    await prisma.agentCommunication.create({ data: { fromId: t.assignee.id, toId: parent.assigneeId, taskId: t.id, kind: t.status === "COMPLETED" ? "deliverable" : "escalation", content: t.status === "COMPLETED" ? `Completed “${t.title}”.` : `“${t.title}” ${t.status.toLowerCase()}: ${t.error ?? ""}` } });
  }
  if (t.status === "FAILED") {
    await prisma.task.update({ where: { id: parent.id }, data: { status: "WAITING_INPUT", input: { ...(parent.input as object), phase: "blocked" } as Prisma.InputJsonValue, error: `Subtask failed: ${t.title}` } });
    await publishEvent(companyId, "task:input-required", { taskId: parent.id, reason: `Subtask “${t.title}” failed` });
    await recordActivity({ companyId, kind: "agent.escalation", message: `“${t.title}” failed — ${parent.assignee?.name ?? "PM"} escalated to you`, employeeId: parent.assigneeId, taskId: parent.id });
    return;
  }
  const siblings = await prisma.task.findMany({ where: { parentId: parent.id }, select: { status: true } });
  if (siblings.every((s) => s.status === "COMPLETED")) {
    const { requeueTask } = await import("../../modules/tasks/tasks.service.js");
    await prisma.task.update({ where: { id: parent.id }, data: { input: { ...(parent.input as object), phase: "review" } as Prisma.InputJsonValue } });
    await requeueTask(companyId, parent.id, "All subtasks completed — PM review");
  }
}
