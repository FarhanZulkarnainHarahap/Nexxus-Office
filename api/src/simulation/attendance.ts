/**
 * Persistent attendance (phase 107). A record is opened on check-in and closed on check-out; both are
 * written only on real presence transitions — never invented for display.
 */
import { prisma } from "../lib/prisma.js";
import { toMinutes, type AttendanceOverride, type WorkSchedule } from "./schedule.js";

const LATE_GRACE_MIN = 15;

/** Inside [start, end) of the shift (overnight shifts wrap midnight). */
function inShift(schedule: WorkSchedule, minute: number) {
  const s = toMinutes(schedule.start), e = toMinutes(schedule.end);
  return e > s ? minute >= s && minute < e : minute >= s || minute < e;
}

export async function recordPresence(
  companyId: string,
  employeeId: string,
  present: boolean,
  ctx: { date: string; minute: number; schedule: WorkSchedule; override: AttendanceOverride | null; source?: "schedule" | "ceo-recall" },
) {
  const open = await prisma.attendanceRecord.findFirst({ where: { employeeId, checkOutAt: null }, orderBy: { checkInAt: "desc" } });
  if (present) {
    if (open) return open; // already checked in
    const start = toMinutes(ctx.schedule.start);
    const sinceStart = (ctx.minute - start + 1440) % 1440;
    const shift = inShift(ctx.schedule, ctx.minute);
    return prisma.attendanceRecord.create({
      data: { companyId, employeeId, date: ctx.date, source: ctx.source ?? "schedule", late: shift && sinceStart > LATE_GRACE_MIN, overtime: !shift || ctx.override?.mode === "recall" },
    });
  }
  if (!open) return null;
  // leaving while the shift is still running (and not because the CEO ended the day) = early departure
  const early = inShift(ctx.schedule, ctx.minute) && ctx.override?.mode !== "end";
  return prisma.attendanceRecord.update({ where: { id: open.id }, data: { checkOutAt: new Date(), earlyLeave: early } });
}

/** Company-local clock context for attendance writes outside the simulation tick (e.g. command arrivals). */
export async function presenceContext(companyId: string) {
  const { localDate, localMinutes, simulationClockOverride } = await import("./routine.js");
  const { scheduleFromSettings } = await import("./schedule.js");
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const s = (c.settings ?? {}) as { timezone?: string; workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[]; attendance?: AttendanceOverride };
  const tz = s.timezone ?? "Asia/Jakarta";
  const now = new Date();
  return { date: localDate(now, tz), minute: simulationClockOverride() ?? localMinutes(now, tz), schedule: scheduleFromSettings(s), override: s.attendance ?? null };
}
