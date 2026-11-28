import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { notFound } from "../../utils/errors.js";
import { parseCommand, type CommandAction } from "./parser.js";
import { arrival, cancelCommand, executeCommand, finish, loadOffice } from "./executor.js";
import { buildRoutine, isWorkingDay, OFF_DUTY, scheduleFromSettings, type AttendanceOverride } from "../../simulation/schedule.js";
import { localDate, localMinutes, localWeekday, simulationClockOverride, slotFor } from "../../simulation/routine.js";

export const commandsRouter = Router();

const ACTIONS = ["recall_office", "return_workstations", "meeting", "break", "resume", "move_to", "end_shift"] as const;
const createBody = z.object({
  text: z.string().trim().min(1).max(2000).optional(),
  action: z.enum(ACTIONS).optional(),
  employeeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  roomId: z.string().min(1).max(64).nullable().optional(),
  source: z.enum(["group-chat", "ai-command", "quick-action", "api"]).default("api"),
});
const idParam = z.object({ id: z.string().min(1).max(64) });

/** Parse + execute. Unrecognised text returns { recognized: false } (the caller falls back to chat). */
export async function runCommand(companyId: string, userId: string, body: z.infer<typeof createBody>) {
  const employees = await prisma.employee.findMany({ where: { companyId, isActive: true }, include: { role: true }, orderBy: { createdAt: "asc" } });
  const { office } = await loadOffice(companyId);
  const rooms = office?.floors.flatMap((f) => f.rooms.map((r) => ({ id: r.id, name: r.name, kind: r.kind }))) ?? [];
  let action: CommandAction | undefined = body.action;
  let ids = body.employeeIds ?? [];
  let roomId = body.roomId ?? null;
  if (!action && body.text) {
    const parsed = parseCommand(body.text, employees, rooms);
    if (!parsed) return { recognized: false as const };
    action = parsed.action;
    // "everyone" is scoped to the caller's audience when given (e.g. the members of a department group)
    ids = parsed.everyone ? (body.employeeIds?.length ? body.employeeIds : employees.map((e) => e.id)) : parsed.employeeIds;
    roomId = parsed.roomId;
  }
  if (!action) return { recognized: false as const };
  if (!ids.length) ids = employees.map((e) => e.id);
  const command = await executeCommand(companyId, userId, body.source, body.text ?? action, action, ids, roomId);
  return { recognized: true as const, command };
}

commandsRouter.post("/", validate({ body: createBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  res.json(await runCommand(cid, sub, req.body));
});

commandsRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  res.json(await prisma.commandExecution.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 20, include: { employees: { include: { employee: { select: { id: true, name: true, avatarUrl: true, role: { select: { title: true } } } } } } } }));
});

commandsRouter.get("/:id", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  const cmd = await prisma.commandExecution.findFirst({ where: { id: String(req.params.id), companyId: cid }, include: { employees: { include: { employee: { select: { id: true, name: true, avatarUrl: true, role: { select: { title: true } } } } } } } });
  if (!cmd) throw notFound("Command");
  res.json(cmd);
});

/** Reported by a client when the character has physically reached its command destination. */
commandsRouter.post("/:id/arrived", validate({ params: idParam, body: z.object({ employeeId: z.string().min(1).max(64) }) }), async (req, res) => {
  const { cid } = authOf(req);
  const cmd = await arrival(cid, String(req.params.id), req.body.employeeId);
  if (!cmd) throw notFound("Command");
  res.json(cmd);
});

commandsRouter.post("/:id/cancel", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  if (!(await prisma.commandExecution.count({ where: { id: String(req.params.id), companyId: cid } }))) throw notFound("Command");
  res.json(await cancelCommand(cid, String(req.params.id)));
});

/** Retry the employees that were blocked/failed/cancelled in a command. */
commandsRouter.post("/:id/retry", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const cmd = await prisma.commandExecution.findFirst({ where: { id: String(req.params.id), companyId: cid }, include: { employees: true } });
  if (!cmd) throw notFound("Command");
  const ids = cmd.employees.filter((r) => ["BLOCKED", "FAILED", "CANCELLED"].includes(r.status)).map((r) => r.employeeId);
  if (!ids.length) return void res.json(await finish(cid, cmd.id));
  res.json(await executeCommand(cid, sub, "api", `retry: ${cmd.text}`, cmd.action as CommandAction, ids, (cmd.destination as { roomId?: string } | null)?.roomId ?? null));
});

/** Authoritative world clock + shift status (phase 105, 113). */
export const worldRouter = Router();
worldRouter.get("/clock", async (req, res) => {
  const { cid } = authOf(req);
  const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const settings = (c.settings ?? {}) as { timezone?: string; workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[]; attendance?: AttendanceOverride };
  const tz = settings.timezone ?? "Asia/Jakarta";
  const now = new Date();
  const override = simulationClockOverride();
  const minute = override ?? localMinutes(now, tz);
  const schedule = scheduleFromSettings(settings);
  const slot = isWorkingDay(schedule, localWeekday(now, tz), localDate(now, tz)) ? slotFor(buildRoutine(schedule), minute, 0, 1, OFF_DUTY) : OFF_DUTY;
  res.json({
    now: now.toISOString(),
    timezone: tz,
    simulatedMinute: minute,
    clockMode: override != null ? "manual (SIMULATION_CLOCK)" : "real-time",
    schedule,
    attendance: settings.attendance ?? null,
    shift: settings.attendance?.mode === "end" ? "ended-by-ceo" : settings.attendance?.mode === "recall" && slot.activity === "away" ? "overtime" : slot.activity === "away" ? "off-duty" : "working-hours",
  });
});
