"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Input, Label } from "@/components/ui/form";
import { QuickActions } from "@/components/commands/quick-actions";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCompany, useEmployees } from "@/services/queries";
import { useAttendance, useScheduleHistory, useWorldClock } from "@/services/commands";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHIFT = { "working-hours": ["Working hours", "success"], "off-duty": ["Off duty", "muted"], overtime: ["Overtime (recalled by CEO)", "warning"], "ended-by-ceo": ["Day ended by CEO", "danger"] } as const;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Work schedule (phases 103–107, 113): saved settings drive the server routine immediately (no refresh). */
export default function SchedulePage() {
  const { data: c, isLoading } = useCompany();
  const { data: clock } = useWorldClock();
  const { data: employees } = useEmployees();
  const { data: attendance } = useAttendance();
  const { data: history } = useScheduleHistory();
  const [holiday, setHoliday] = useState("");
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ timezone?: string; workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[] }>({});
  const [err, setErr] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  if (isLoading || !c) return <AppShell title="Work Schedule"><Skeleton className="h-40" /></AppShell>;
  const s = c.settings;
  const days = edit.workingDays ?? s.workingDays ?? [0, 1, 2, 3, 4, 5, 6];
  const start = edit.workdayStart ?? s.workdayStart ?? "08:00";
  const end = edit.workdayEnd ?? s.workdayEnd ?? "17:00";
  const holidays = edit.holidays ?? s.holidays ?? [];
  const save = async () => {
    setErr(null);
    setSaved(false);
    try {
      await api("/company", { method: "PATCH", body: { settings: { timezone: edit.timezone ?? s.timezone ?? "Asia/Jakarta", workdayStart: start, workdayEnd: end, workingDays: days, holidays } } });
      setEdit({});
      setSaved(true);
      await Promise.all([qc.invalidateQueries({ queryKey: ["schedule-history"] }), qc.invalidateQueries({ queryKey: ["company"] }), qc.invalidateQueries({ queryKey: ["world-clock"] }), qc.invalidateQueries({ queryKey: ["employees"] })]);
    } catch (e) { setErr(e); }
  };
  const toggleDay = (d: number) => setEdit({ ...edit, workingDays: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort() });
  const present = employees?.filter((e) => e.state && e.state.status !== "OFFLINE" && e.state.activity !== "away") ?? [];
  const shift = clock ? SHIFT[clock.shift] : null;

  return (
    <AppShell title="Work Schedule" subtitle={clock ? `World clock ${hhmm(clock.simulatedMinute)} · ${clock.timezone} · ${clock.clockMode}` : undefined} actions={<Button size="sm" variant="primary" disabled={!Object.keys(edit).length} onClick={save}>Save schedule</Button>}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Working hours">
          <div className="grid gap-3 sm:grid-cols-3">
            <Label>Timezone<Input value={edit.timezone ?? s.timezone ?? "Asia/Jakarta"} onChange={(e) => setEdit({ ...edit, timezone: e.target.value })} /></Label>
            <Label>Start<Input type="time" value={start} onChange={(e) => setEdit({ ...edit, workdayStart: e.target.value })} /></Label>
            <Label hint={end <= start ? "Overnight shift (ends next day)" : undefined}>End<Input type="time" value={end} onChange={(e) => setEdit({ ...edit, workdayEnd: e.target.value })} /></Label>
          </div>
          <p className="mt-3 mb-1 text-[12px] text-muted">Working days</p>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => (
              <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => toggleDay(i)} className={cn("rounded-md border px-2.5 py-1 text-[12px]", days.includes(i) ? "border-accent/60 bg-primary/15 text-fg" : "border-line text-subtle")}>{d}</button>
            ))}
          </div>
          <p className="mt-3 mb-1 text-[12px] text-muted">Holidays (off duty all day)</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {holidays.map((h) => (
              <button key={h} type="button" title="Remove holiday" onClick={() => setEdit({ ...edit, holidays: holidays.filter((x) => x !== h) })} className="rounded-md border border-line px-2 py-0.5 text-[11.5px] hover:border-danger/60">{h} ×</button>
            ))}
            <Input type="date" value={holiday} onChange={(e) => setHoliday(e.target.value)} className="h-7 w-40 text-[12px]" aria-label="Holiday date" />
            <Button size="sm" variant="ghost" disabled={!holiday || holidays.includes(holiday)} onClick={() => { setEdit({ ...edit, holidays: [...holidays, holiday].sort() }); setHoliday(""); }}>Add</Button>
          </div>
          <p className="mt-3 text-[11.5px] text-subtle">Lunch, prayer, coffee and the meeting are placed inside the shift automatically. Saving re-evaluates every employee immediately and broadcasts the change to open offices.</p>
          {saved && <p className="mt-1 text-[11.5px] text-success">Saved — employees re-evaluated against the new schedule.</p>}
          <ErrorNote error={err} />
        </Card>

        <Card title="Today">
          <div className="flex items-center gap-2">
            {shift && <Badge tone={shift[1]}>{shift[0]}</Badge>}
            <span className="text-[12.5px] text-muted">{present.length}/{employees?.length ?? 0} present in the office</span>
          </div>
          {c.settings.attendance && <p className="mt-1 text-[11.5px] text-subtle">CEO override “{c.settings.attendance.mode}” since {new Date(c.settings.attendance.since).toLocaleTimeString()} — use “Resume autonomous schedule” to clear it.</p>}
          <div className="mt-3"><QuickActions /></div>
        </Card>

        <Card title={`Attendance log ${attendance?.date ?? ""}`}>
          {!attendance?.items.length && <p className="text-[12px] text-subtle">No check-ins recorded today yet.</p>}
          <ul className="max-h-72 space-y-1 overflow-y-auto text-[12px]">
            {attendance?.items.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <Avatar name={a.employee.name} src={a.employee.avatarUrl} size={18} />
                <span className="min-w-0 flex-1 truncate">{a.employee.name}</span>
                <span className="text-subtle tabular-nums">{new Date(a.checkInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} → {a.checkOutAt ? new Date(a.checkOutAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "now"}</span>
                {a.source === "ceo-recall" && <Badge tone="primary">recall</Badge>}
                {a.late && <Badge tone="warning">late</Badge>}
                {a.overtime && <Badge tone="warning">overtime</Badge>}
                {a.earlyLeave && <Badge tone="danger">early leave</Badge>}
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Schedule history">
          {!history?.length && <p className="text-[12px] text-subtle">No schedule changes saved yet.</p>}
          <ul className="max-h-72 space-y-1 overflow-y-auto text-[12px]">
            {history?.map((h) => (
              <li key={h.id} className="flex gap-2">
                <span className="shrink-0 text-subtle">{new Date(h.at).toLocaleString()}</span>
                <span className="min-w-0 truncate">{Object.entries(h.change).map(([k, v]) => `${k}: ${Array.isArray(v) ? (k === "workingDays" ? v.map((d) => DAYS[d as number]).join(",") : v.join(", ") || "none") : String(v)}`).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Attendance now" className="xl:col-span-2">
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {employees?.map((e) => {
              const st = e.state;
              const away = !st || st.status === "OFFLINE" || st.activity === "away";
              return (
                <li key={e.id} className="flex items-center gap-2 rounded-lg border border-line/60 bg-card/40 px-2 py-1.5">
                  <Avatar name={e.name} src={e.avatarUrl} color={e.accentColor} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium">{e.name}</p>
                    <p className="truncate text-[11px] text-subtle">{st?.activityLabel ?? (away ? "Off duty" : st?.activity)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <Badge tone={away ? "muted" : "success"}>{away ? "away" : "present"}</Badge>
                    {st?.position?.commandId && <Badge tone="primary">CEO command</Badge>}
                    {e.currentTask && <Badge tone="warning">AI task</Badge>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </AppShell>
  );
}
