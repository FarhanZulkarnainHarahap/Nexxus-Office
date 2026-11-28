"use client";

import { Fragment, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Input, Label, Select } from "@/components/ui/form";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { useCompany, useLayoutVersions, useOffices } from "@/services/queries";

export default function CompanyPage() {
  const { data: c, isLoading } = useCompany();
  const { data: offices } = useOffices();
  const [officeForHistory, setOfficeForHistory] = useState("");
  const histOffice = officeForHistory || c?.defaultOfficeId || offices?.[0]?.id;
  const { data: versions } = useLayoutVersions(histOffice);
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ name?: string; defaultOfficeId?: string; timezone?: string; workdayStart?: string; workdayEnd?: string; sim?: boolean }>({});
  const [err, setErr] = useState<unknown>(null);
  if (isLoading || !c) return <AppShell title="Company"><Skeleton className="h-40" /></AppShell>;
  const save = async () => {
    setErr(null);
    try {
      await api("/company", { method: "PATCH", body: { name: edit.name, defaultOfficeId: edit.defaultOfficeId, settings: { timezone: edit.timezone ?? c.settings.timezone, workdayStart: edit.workdayStart ?? c.settings.workdayStart, workdayEnd: edit.workdayEnd ?? c.settings.workdayEnd, simulation: { enabled: edit.sim ?? c.settings.simulation?.enabled ?? true } } } });
      setEdit({});
      await qc.invalidateQueries();
    } catch (e) { setErr(e); }
  };
  const rollback = async (v: number) => {
    if (!histOffice || !confirm(`Restore layout version ${v}? A new version is created; nothing is deleted from history.`)) return;
    setErr(null);
    try { await api(`/offices/${histOffice}/layout-versions/${v}/rollback`, { method: "POST" }); await qc.invalidateQueries(); } catch (e) { setErr(e); }
  };
  return (
    <AppShell title="Company" subtitle={`Level ${c.level} · ${c.xp} XP`} actions={<Button size="sm" variant="primary" disabled={!Object.keys(edit).length} onClick={save}>Save</Button>}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Company profile">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label>Name<Input value={edit.name ?? c.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Label>
            <Label>Default office<Select value={edit.defaultOfficeId ?? c.defaultOfficeId ?? ""} onChange={(e) => setEdit({ ...edit, defaultOfficeId: e.target.value })}>{offices?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Label>
            <Label>Timezone<Input value={edit.timezone ?? c.settings.timezone ?? "Asia/Jakarta"} onChange={(e) => setEdit({ ...edit, timezone: e.target.value })} /></Label>
            <div className="grid grid-cols-2 gap-2">
              <Label>Workday start<Input type="time" value={edit.workdayStart ?? c.settings.workdayStart ?? "08:00"} onChange={(e) => setEdit({ ...edit, workdayStart: e.target.value })} /></Label>
              <Label>Workday end<Input type="time" value={edit.workdayEnd ?? c.settings.workdayEnd ?? "17:00"} onChange={(e) => setEdit({ ...edit, workdayEnd: e.target.value })} /></Label>
            </div>
            <label className="flex items-center gap-2 text-[12.5px] sm:col-span-2"><input type="checkbox" checked={edit.sim ?? c.settings.simulation?.enabled ?? true} onChange={(e) => setEdit({ ...edit, sim: e.target.checked })} />Daily-life simulation (coffee, lunch, prayer, billiards…) — always labelled “simulated”, never mixed with real work</label>
          </div>
          <div className="mt-2"><ErrorNote error={err} /></div>
        </Card>
        <Card title="Overview">
          <dl className="grid grid-cols-2 gap-y-1 text-[13px]"><dt className="text-subtle">Employees</dt><dd>{c.stats.employees}</dd><dt className="text-subtle">Projects</dt><dd>{c.stats.projects}</dd><dt className="text-subtle">Offices</dt><dd>{c.stats.offices}</dd>{Object.entries(c.stats.tasks).map(([k, v]) => <Fragment key={k}><dt className="text-subtle">Tasks · {k.toLowerCase()}</dt><dd>{v}</dd></Fragment>)}</dl>
        </Card>
        <Card title="Layout history & rollback" className="xl:col-span-2" actions={<Select className="max-w-[220px]" value={histOffice ?? ""} onChange={(e) => setOfficeForHistory(e.target.value)} aria-label="Office">{offices?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>}>
          {versions?.length ? (
            <ul className="divide-y divide-line/60">
              {versions.map((v, i) => (
                <li key={v.id} className="flex items-center justify-between gap-2 py-1.5 text-[13px]">
                  <span><Badge tone={i === 0 ? "primary" : "muted"}>v{v.version}</Badge> {v.note || "—"} <span className="text-[11px] text-subtle">· {timeAgo(v.createdAt)}</span></span>
                  {i > 0 && <Button size="sm" onClick={() => rollback(v.version)}>Restore</Button>}
                </li>
              ))}
            </ul>
          ) : <Empty>No versions.</Empty>}
        </Card>
      </div>
    </AppShell>
  );
}
