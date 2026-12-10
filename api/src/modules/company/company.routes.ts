import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, forbidden } from "../../utils/errors.js";
import { simulationTick } from "../../simulation/routine.js";
import { publishEvent } from "../../sockets/events.js";

export const companyRouter = Router();

/** Company-wide settings schema (validated; unknown keys rejected). */
export const settingsSchema = z
  .object({
    timezone: z.string().max(60).refine(value => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }, "Invalid timezone").optional(),
    workdayStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    workdayEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    /** Company-local weekdays (0 = Sunday … 6 = Saturday); default every day. */
    workingDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(100).optional(),
    simulation: z.object({ enabled: z.boolean(), speed: z.number().min(0.25).max(20), prayerEmployeeIds: z.array(z.string().min(1).max(64)).max(100), maxBreaks: z.number().int().min(0).max(20), maxCoffee: z.number().int().min(0).max(20), maxDining: z.number().int().min(0).max(20), maxBilliards: z.number().int().min(0).max(2) }).partial().strict().optional(),
    ai: z.object({ maxDelegationDepth: z.number().int().min(0).max(5), maxSubtasksPerPlan: z.number().int().min(1).max(30), dailyTokenBudget: z.number().int().min(0), maxOutputTokensPerCall: z.number().int().min(1).max(32768) }).partial().optional(),
  })
  .strict();

companyRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const [employees, projects, tasks, offices] = await Promise.all([
    prisma.employee.count({ where: { companyId: cid, isActive: true } }),
    prisma.project.count({ where: { companyId: cid } }),
    prisma.task.groupBy({ by: ["status"], where: { companyId: cid }, _count: true }),
    prisma.office.count({ where: { companyId: cid } }),
  ]);
  res.json({ ...c, stats: { employees, projects, offices, tasks: Object.fromEntries(tasks.map((t) => [t.status, t._count])) } });
});

const patchBody = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  defaultOfficeId: z.string().nullable().optional(),
  settings: settingsSchema.optional(),
});

companyRouter.patch("/", validate({ body: patchBody }), async (req, res) => {
  const { cid, sub, role } = authOf(req);
  if (role !== "OWNER" && role !== "ADMIN") throw forbidden("Only owners and admins can change company settings");
  const b = req.body as z.infer<typeof patchBody>;
  if (b.defaultOfficeId && !(await prisma.office.count({ where: { id: b.defaultOfficeId, companyId: cid } }))) throw badRequest("Unknown office");
  const prayerIds = b.settings?.simulation?.prayerEmployeeIds;
  if (prayerIds?.length && await prisma.employee.count({ where: { id: { in: [...new Set(prayerIds)] }, companyId: cid } }) !== new Set(prayerIds).size) throw badRequest("Unknown employee in prayer preferences");
  const current = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const existing = current.settings as Record<string, Prisma.InputJsonValue>;
  const settings = b.settings ? ({ ...existing, ...b.settings,
    ...(b.settings.simulation ? { simulation: { ...(existing.simulation as object ?? {}), ...b.settings.simulation } } : {}),
    ...(b.settings.ai ? { ai: { ...(existing.ai as object ?? {}), ...b.settings.ai } } : {}),
  } as Prisma.InputJsonValue) : undefined;
  const c = await prisma.company.update({ where: { id: cid }, data: { name: b.name, defaultOfficeId: b.defaultOfficeId, settings } });
  await prisma.auditLog.create({ data: { userId: sub, action: "company.update", target: cid, data: b as Prisma.InputJsonValue } });
  // Schedule changes apply immediately: re-evaluate attendance now (no restart / refresh / 30 s wait)
  if (b.settings && ("workdayStart" in b.settings || "workdayEnd" in b.settings || "workingDays" in b.settings || "holidays" in b.settings || "timezone" in b.settings || b.settings.simulation)) {
    const changed = await simulationTick(new Date(), cid);
    await publishEvent(cid, "company:schedule-updated", { settings: c.settings, reevaluated: changed });
  }
  res.json(c);
});

/** Attendance records (check-in / check-out) for one company-local date (phase 107). */
companyRouter.get("/attendance", validate({ query: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }) }), async (req, res) => {
  const { cid } = authOf(req);
  const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const { localDate } = await import("../../simulation/routine.js");
  const date = (req.query as { date?: string }).date ?? localDate(new Date(), ((c.settings ?? {}) as { timezone?: string }).timezone ?? "Asia/Jakarta");
  const items = await prisma.attendanceRecord.findMany({ where: { companyId: cid, date }, orderBy: { checkInAt: "asc" }, include: { employee: { select: { id: true, name: true, avatarUrl: true } } } });
  res.json({ date, items });
});

/** Schedule history: every saved change to working hours / days / holidays / timezone (from the audit log). */
companyRouter.get("/schedule-history", async (req, res) => {
  const { cid } = authOf(req);
  const logs = await prisma.auditLog.findMany({ where: { action: "company.update", target: cid }, orderBy: { createdAt: "desc" }, take: 50 });
  const keys = ["workdayStart", "workdayEnd", "workingDays", "holidays", "timezone"];
  res.json(
    logs
      .map((l) => ({ id: l.id, at: l.createdAt, userId: l.userId, change: Object.fromEntries(Object.entries(((l.data ?? {}) as { settings?: Record<string, unknown> }).settings ?? {}).filter(([k]) => keys.includes(k))) }))
      .filter((x) => Object.keys(x.change).length),
  );
});
