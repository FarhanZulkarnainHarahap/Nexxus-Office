/**
 * Daily-life simulation (clearly separate from real AI work).
 *
 * Every tick the worker decides what each NON-working employee is doing according to a
 * configurable daily routine, reserves a concrete seat / interaction point for it in the company's
 * default office, and persists it in EmployeeState with `simulated: true`. Real task execution
 * (status WORKING / WAITING_*) always wins and is never overwritten here.
 */
import { prisma, type EmployeeStatus, type Prisma } from "../lib/prisma.js";
import { publishEvent } from "../sockets/events.js";
import { admitActivity, scheduleOffset, type SimulationPolicy } from "./policy.js";
import { logger } from "../lib/logger.js";
import { recordPresence } from "./attendance.js";
import { buildRoutine, isWorkingDay, OFF_DUTY, scheduleFromSettings, toMinutes, type AttendanceOverride, type WorkSchedule } from "./schedule.js";

export type RoutineSlot = { from: string; to: string; activity: SimActivity; label: string; status: EmployeeStatus; share?: number };
export type SimActivity = "arrive" | "desk" | "coffee" | "lunch" | "pray" | "meeting" | "billiards" | "rest" | "away";

/** Default schedule (company-local time). `share` = fraction of employees doing it in that slot (staggered). */
export const DEFAULT_ROUTINE: RoutineSlot[] = [
  { from: "00:00", to: "07:45", activity: "away", label: "Off duty", status: "OFFLINE" },
  { from: "07:45", to: "08:15", activity: "arrive", label: "Arriving", status: "IDLE" },
  { from: "08:15", to: "10:00", activity: "desk", label: "At workstation", status: "IDLE" },
  { from: "10:00", to: "10:30", activity: "coffee", label: "Coffee break", status: "ON_BREAK", share: 0.5 },
  { from: "10:30", to: "11:30", activity: "meeting", label: "Team sync", status: "IN_MEETING", share: 0.45 },
  { from: "11:30", to: "12:00", activity: "desk", label: "At workstation", status: "IDLE" },
  { from: "12:00", to: "12:30", activity: "pray", label: "Prayer", status: "ON_BREAK", share: 0.35 },
  { from: "12:30", to: "13:15", activity: "lunch", label: "Lunch", status: "ON_BREAK" },
  { from: "13:15", to: "15:00", activity: "desk", label: "At workstation", status: "IDLE" },
  { from: "15:00", to: "15:30", activity: "coffee", label: "Coffee break", status: "ON_BREAK", share: 0.5 },
  { from: "15:30", to: "16:30", activity: "desk", label: "At workstation", status: "IDLE" },
  { from: "16:30", to: "17:15", activity: "billiards", label: "Billiards", status: "ON_BREAK", share: 0.3 },
  { from: "16:30", to: "17:15", activity: "rest", label: "Relaxing", status: "ON_BREAK", share: 0.3 },
  { from: "17:15", to: "18:00", activity: "desk", label: "Wrapping up", status: "IDLE" },
  { from: "18:00", to: "24:00", activity: "away", label: "Off duty", status: "OFFLINE" },
];

/** Which furniture satisfies an activity: asset ids + interaction kind ("seat" = asset seats). */
const TARGETS: Record<Exclude<SimActivity, "desk" | "away" | "arrive">, { assets: RegExp; kind: string }> = {
  coffee: { assets: /^(coffee-machine|coffee-cart|water-dispenser)$/, kind: "use" },
  lunch: { assets: /^chair-dining$/, kind: "seat" },
  pray: { assets: /^rug-prayer$/, kind: "pray" },
  meeting: { assets: /^chair-conference$/, kind: "seat" },
  billiards: { assets: /^billiard-table$/, kind: "play" },
  rest: { assets: /^(sofa-|armchair-|ottoman)/, kind: "seat" },
};

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/**
 * Development-only clock override for the daily-life simulation (e.g. SIMULATION_CLOCK=10:30), used to
 * inspect office routines outside working hours. Ignored in production. It only changes *simulated*
 * activities (always labelled as such); real AI task execution never depends on this clock.
 */
export function simulationClockOverride(env: NodeJS.ProcessEnv = process.env): number | null {
  if (env.NODE_ENV === "production") return null;
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(env.SIMULATION_CLOCK ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function localMinutes(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")!.value), m = Number(parts.find((p) => p.type === "minute")!.value);
  return h * 60 + m;
}

/** Deterministic per-employee pick of the slot for a time (staggered by `share`). */
export function slotFor(routine: RoutineSlot[], minute: number, employeeIndex: number, employeeCount: number, fallback?: RoutineSlot) {
  const active = routine.filter((s) => minute >= minutes(s.from) && minute < minutes(s.to));
  const rank = employeeCount > 1 ? employeeIndex / employeeCount : 0;
  let acc = 0;
  for (const s of active) {
    if (s.share == null) continue;
    if (rank >= acc && rank < acc + s.share) return s;
    acc += s.share;
  }
  return active.find((s) => s.share == null) ?? fallback ?? { from: "", to: "", activity: "desk" as const, label: "At workstation", status: "IDLE" as const };
}

type Point = { kind: string; x: number; y: number; z: number; facing: number };

/** Company-local weekday (0 = Sunday). */
export function localWeekday(now: Date, timezone: string) {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(d);
}

/** Attendance-only routine: at the workstation during the shift (overnight wraps), off duty otherwise. */
function deskOnlyRoutine(schedule: WorkSchedule): RoutineSlot[] {
  const desk = { activity: "desk" as const, label: "At workstation", status: "IDLE" as const };
  const s = toMinutes(schedule.start), e = toMinutes(schedule.end);
  const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return e > s ? [{ ...desk, from: hh(s), to: hh(e) }] : [{ ...desk, from: hh(s), to: "24:00" }, { ...desk, from: "00:00", to: hh(e) }];
}

/** Company-local calendar date, YYYY-MM-DD. */
export function localDate(now: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Command executions that currently pin an employee (CEO command wins over the routine). */
const ACTIVE_COMMAND = ["ACCEPTED", "NAVIGATING", "ARRIVED"];

export async function simulationTick(now = new Date(), onlyCompanyId?: string) {
  const companies = await prisma.company.findMany({ where: { defaultOfficeId: { not: null }, ...(onlyCompanyId ? { id: onlyCompanyId } : {}) } });
  let changed = 0;
  for (const c of companies) {
    const settings = (c.settings ?? {}) as { timezone?: string; simulation?: SimulationPolicy; workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[]; attendance?: AttendanceOverride };
    // Lifestyle simulation off → no breaks/coffee/meetings, but attendance still follows the schedule
    // (otherwise saved hours, "resume" and "end working day" would silently do nothing).
    const lifestyle = settings.simulation?.enabled !== false;
    const tz = settings.timezone ?? "Asia/Jakarta";
    const minute = simulationClockOverride() ?? localMinutes(now, tz);
    const office = await prisma.office.findUnique({ where: { id: c.defaultOfficeId! }, include: { floors: { include: { objects: true, rooms: true } } } });
    if (!office) continue;
    const assets = new Map((await prisma.furnitureAsset.findMany({ select: { id: true, seats: true, interactionPoints: true } })).map((a) => [a.id, a]));
    const employees = await prisma.employee.findMany({ where: { companyId: c.id, isActive: true }, include: { state: true }, orderBy: { createdAt: "asc" } });
    // the routine comes from the company's saved schedule (not a hard-coded table)
    const schedule = scheduleFromSettings(settings);
    const routine = lifestyle ? buildRoutine(schedule) : deskOnlyRoutine(schedule);
    const today = localDate(now, tz);
    const workingDay = isWorkingDay(schedule, localWeekday(now, tz), today);
    const override = settings.attendance ?? null;
    const pinned = new Set((await prisma.employeeCommandExecution.findMany({ where: { employee: { companyId: c.id }, status: { in: ACTIVE_COMMAND } }, select: { employeeId: true } })).map((x) => x.employeeId));

    // Reservations: real work and other employees' current targets are taken.
    const taken = new Set<string>();
    for (const e of employees) {
      const pos = e.state?.position as { objectId?: string; point?: number } | null;
      if (pos?.objectId) taken.add(`${pos.objectId}:${pos.point ?? 0}`);
    }

    const counts: Partial<Record<SimActivity, number>> = {};
    for (const [i, e] of employees.entries()) {
      const st = e.state;
      if (st && (st.currentTaskId || (!st.simulated && ["WORKING", "WAITING_INPUT", "WAITING_APPROVAL"].includes(st.status)))) continue; // real work wins
      if (pinned.has(e.id)) continue; // an explicit CEO command is in progress for this employee
      const localMinute = (minute + scheduleOffset(e.id) + 1440) % 1440;
      let base = workingDay ? slotFor(routine, localMinute, i, employees.length, OFF_DUTY) : OFF_DUTY;
      if (override?.mode === "end") base = OFF_DUTY;
      else if (override?.mode === "recall" && base.activity === "away") base = { from: "", to: "", activity: "desk", label: "Overtime (recalled by CEO)", status: "IDLE" };
      const slot = { ...(lifestyle ? admitActivity(base, e.id, settings.simulation ?? {}, counts) : base) };
      const prev = st?.position as { objectId?: string; point?: number; activity?: string } | null;
      if (st?.simulated && st.activity === slot.activity && prev?.activity === slot.activity) { counts[slot.activity] = (counts[slot.activity] ?? 0) + 1; continue; } // unchanged

      let target: { objectId: string; point: number; floorId: string; roomId: string | null } | null = null;
      if (slot.activity === "desk" || slot.activity === "arrive") {
        const desk = office.floors.flatMap((f) => f.objects).find((o) => o.id === e.workstationId);
        if (desk) target = { objectId: desk.id, point: 0, floorId: desk.floorId, roomId: desk.roomId };
      } else if (slot.activity !== "away") {
        const spec = TARGETS[slot.activity];
        outer: for (const f of office.floors) {
          for (const o of f.objects) {
            if (!spec.assets.test(o.assetId)) continue;
            const a = assets.get(o.assetId);
            const pts = ((spec.kind === "seat" ? a?.seats : a?.interactionPoints) ?? []) as Point[];
            for (const [pi, p] of pts.entries()) {
              if (spec.kind !== "seat" && p.kind !== spec.kind) continue;
              const key = `${o.id}:${pi}`;
              if (taken.has(key) && !(prev?.objectId === o.id && prev?.point === pi)) continue;
              target = { objectId: o.id, point: pi, floorId: f.id, roomId: o.roomId };
              break outer;
            }
          }
        }
      }
      // A full recreation area falls back to the actual desk, not a location-less desk state.
      if (!target && slot.activity !== "away") {
        const desk = office.floors.flatMap(f => f.objects).find(o => o.id === e.workstationId);
        if (desk) target = { objectId: desk.id, point: 0, floorId: desk.floorId, roomId: desk.roomId };
        slot.activity = "desk"; slot.label = "At workstation"; slot.status = "IDLE";
      }
      if (prev?.objectId) taken.delete(`${prev.objectId}:${prev.point ?? 0}`);
      if (target) taken.add(`${target.objectId}:${target.point}`);
      // Nothing free for this activity → stay at the workstation.
      const activity = target || slot.activity === "away" ? slot.activity : "desk";
      const data = {
        status: (activity === "desk" ? "IDLE" : slot.status) as EmployeeStatus,
        activity,
        activityLabel: activity === "desk" ? (slot.activity === "desk" ? slot.label : "At workstation") : slot.label,
        simulated: true,
        currentTaskId: null,
        floorId: target?.floorId ?? null,
        roomId: target?.roomId ?? null,
        position: (target ? { objectId: target.objectId, point: target.point, activity } : { activity }) as Prisma.InputJsonValue,
      };
      // Compare-and-set prevents a task started after this tick's read from being overwritten.
      if (st) {
        const result = await prisma.employeeState.updateMany({ where: { employeeId: e.id, updatedAt: st.updatedAt, currentTaskId: null }, data });
        if (!result.count) continue;
      } else {
        const result = await prisma.employeeState.createMany({ data: [{ employeeId: e.id, ...data }], skipDuplicates: true });
        if (!result.count) continue;
      }
      counts[activity] = (counts[activity] ?? 0) + 1;
      const row = await prisma.employeeState.findUniqueOrThrow({ where: { employeeId: e.id } });
      const wasAway = !st || st.activity === "away";
      if (wasAway !== (activity === "away")) await recordPresence(c.id, e.id, activity !== "away", { date: today, minute, schedule, override });
      await publishEvent(c.id, "employee:status", row);
      changed++;
    }
  }
  if (changed) logger.debug({ changed }, "simulation tick");
  return changed;
}
