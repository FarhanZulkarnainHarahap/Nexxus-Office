/**
 * Company work schedule → daily routine (phase 103–107).
 *
 * Root cause of "changing working hours does nothing / employees stay offline": the simulation used a
 * hard-coded routine (07:45–18:00) and never read `settings.workdayStart/End`. The routine is now built
 * from the company schedule on every tick, and an attendance override (CEO recall / end of shift)
 * takes precedence over the clock until the CEO resumes the autonomous schedule.
 */
import type { RoutineSlot } from "./routine.js";

export type AttendanceOverride = { mode: "recall" | "end"; since: string } | null;
export type WorkSchedule = { start: string; end: string; workingDays: number[]; holidays?: string[] };

export const DEFAULT_SCHEDULE: WorkSchedule = { start: "08:00", end: "17:00", workingDays: [0, 1, 2, 3, 4, 5, 6] };

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const toHHMM = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export function scheduleFromSettings(settings: { workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[] }): WorkSchedule {
  return {
    start: settings.workdayStart ?? DEFAULT_SCHEDULE.start,
    end: settings.workdayEnd ?? DEFAULT_SCHEDULE.end,
    workingDays: settings.workingDays?.length ? settings.workingDays : DEFAULT_SCHEDULE.workingDays,
    holidays: settings.holidays ?? [],
  };
}

/**
 * Build the daily routine for a working window. Works for overnight shifts (end ≤ start).
 * Slots are expressed in minutes from midnight; the overnight case is expanded across midnight.
 */
export function buildRoutine(schedule: WorkSchedule): RoutineSlot[] {
  const start = toMin(schedule.start);
  let end = toMin(schedule.end);
  if (end <= start) end += 1440; // overnight shift
  const len = end - start;
  const work: { from: number; to: number; slot: Omit<RoutineSlot, "from" | "to"> }[] = [];
  const desk = { activity: "desk" as const, label: "At workstation", status: "IDLE" as const };
  const add = (from: number, to: number, slot: Omit<RoutineSlot, "from" | "to">) => {
    if (to > from) work.push({ from, to, slot });
  };
  // events inside the window (only those that fit); one event may hold parallel slots (billiards | rest)
  type Slot = Omit<RoutineSlot, "from" | "to">;
  const events: { at: number; dur: number; slots: Slot[] }[] = [];
  if (len >= 240) events.push({ at: start + 120, dur: 30, slots: [{ activity: "coffee", label: "Coffee break", status: "ON_BREAK", share: 0.5 }] });
  if (len >= 300) events.push({ at: start + 150, dur: 60, slots: [{ activity: "meeting", label: "Team sync", status: "IN_MEETING", share: 0.45 }] });
  // prayer + lunch around noon if noon falls inside the window, else around the middle of the shift
  const noon = [720, 720 + 1440].find((n) => n >= start + 60 && n + 75 <= end) ?? (len >= 360 ? start + Math.round(len / 2) - 30 : null);
  if (noon != null) {
    events.push({ at: noon, dur: 30, slots: [{ activity: "pray", label: "Prayer", status: "ON_BREAK", share: 0.35 }] });
    events.push({ at: noon + 30, dur: 45, slots: [{ activity: "lunch", label: "Lunch", status: "ON_BREAK" }] });
  }
  if (len >= 360) events.push({ at: end - 150, dur: 30, slots: [{ activity: "coffee", label: "Coffee break", status: "ON_BREAK", share: 0.5 }] });
  if (len >= 300) events.push({ at: end - 75, dur: 45, slots: [{ activity: "billiards", label: "Billiards", status: "ON_BREAK", share: 0.3 }, { activity: "rest", label: "Relaxing", status: "ON_BREAK", share: 0.3 }] });
  events.sort((a, b) => a.at - b.at);
  // fill the gaps with desk time; events overlapping an earlier one are dropped (short shifts)
  let cursor = start;
  for (const ev of events) {
    if (ev.at < cursor || ev.at + ev.dur > end) continue;
    add(cursor, ev.at, desk);
    for (const sl of ev.slots) add(ev.at, ev.at + ev.dur, sl);
    // shared events (coffee, meeting, billiards…) only take part of the team: everyone else stays at work
    if (ev.slots.every((sl) => sl.share != null)) add(ev.at, ev.at + ev.dur, desk);
    cursor = ev.at + ev.dur;
  }
  add(cursor, end - 30, desk);
  add(Math.max(cursor, end - 30), end, { activity: "desk", label: "Wrapping up", status: "IDLE" });

  const routine: RoutineSlot[] = [];
  const push = (from: number, to: number, slot: Omit<RoutineSlot, "from" | "to">) => {
    // split across midnight into [from,1440) and [0,to-1440)
    if (to <= 1440) routine.push({ ...slot, from: toHHMM(from), to: to === 1440 ? "24:00" : toHHMM(to) });
    else if (from >= 1440) routine.push({ ...slot, from: toHHMM(from - 1440), to: toHHMM(to - 1440) });
    else {
      routine.push({ ...slot, from: toHHMM(from), to: "24:00" });
      routine.push({ ...slot, from: "00:00", to: toHHMM(to - 1440) });
    }
  };
  push(start - 20, start, { activity: "arrive", label: "Arriving", status: "IDLE" });
  for (const w of work) push(w.from, w.to, w.slot);
  return routine;
}

/** Slot used when no routine slot covers the minute (outside working hours). */
export const OFF_DUTY: RoutineSlot = { from: "", to: "", activity: "away", label: "Off duty", status: "OFFLINE" };

/** Is the company-local `weekday` (0 = Sunday) / `date` (YYYY-MM-DD) a working day? Holidays are off. */
export function isWorkingDay(schedule: WorkSchedule, weekday: number, date?: string) {
  return schedule.workingDays.includes(weekday) && !(date && schedule.holidays?.includes(date));
}

export const toMinutes = toMin;
