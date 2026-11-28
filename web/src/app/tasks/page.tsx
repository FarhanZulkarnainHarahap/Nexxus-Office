"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dialog, ErrorNote, Input, Label, Pager, Select, Textarea } from "@/components/ui/form";
import { Uploader } from "@/components/app/uploader";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { taskStatusMeta } from "@/lib/status";
import { useEmployees, useProjects, useTaskList } from "@/services/queries";

const KINDS = ["general", "code", "design", "data", "research", "test", "project_plan"];

export default function TasksPage() {
  const [f, setF] = useState({ q: "", status: "", assigneeId: "", projectId: "", page: 1 });
  const { data, isLoading, error } = useTaskList(f);
  const { data: employees } = useEmployees();
  const { data: projects } = useProjects();
  const [open, setOpen] = useState(false);
  const blank = { title: "", description: "", assigneeId: "", projectId: "", kind: "general", priority: "MEDIUM", requiresApproval: false, scheduledFor: "", autoStart: true };
  const [form, setForm] = useState(blank);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const qc = useQueryClient();
  const set = (k: string, v: string) => setF({ ...f, [k]: v, page: 1 });

  const create = async () => {
    setErr(null);
    try {
      await api("/tasks", {
        method: "POST",
        body: { ...form, assigneeId: form.assigneeId || undefined, projectId: form.projectId || undefined, scheduledFor: form.scheduledFor ? new Date(form.scheduledFor).toISOString() : undefined, fileIds, idempotencyKey: crypto.randomUUID(), autoStart: form.autoStart && Boolean(form.assigneeId) },
      });
      setOpen(false);
      setForm(blank);
      setFileIds([]);
      await qc.invalidateQueries({ queryKey: ["tasks"] });
    } catch (e) {
      setErr(e);
    }
  };

  return (
    <AppShell title="Tasks" subtitle="Real AI work: queued, executed in the background worker, with logs and downloadable deliverables." actions={<Button size="sm" variant="primary" onClick={() => setOpen(true)}>New task</Button>}>
      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input placeholder="Search title or description" value={f.q} onChange={(e) => set("q", e.target.value)} aria-label="Search tasks" />
        <Select value={f.status} onChange={(e) => set("status", e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(taskStatusMeta).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <Select value={f.assigneeId} onChange={(e) => set("assigneeId", e.target.value)} aria-label="Assignee">
          <option value="">All employees</option>
          {employees?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </Select>
        <Select value={f.projectId} onChange={(e) => set("projectId", e.target.value)} aria-label="Project">
          <option value="">All projects</option>
          {projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </div>
      {isLoading && <Skeleton className="h-48" />}
      <ErrorNote error={error} />
      {data && !data.items.length && <Empty>No tasks match.</Empty>}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-white/[0.03] text-[11px] tracking-wide text-subtle uppercase">
              <tr><th className="px-3 py-2">Task</th><th className="px-3 py-2">Assignee</th><th className="px-3 py-2">Project</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Updated</th></tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id} className="border-t border-line/60 hover:bg-white/[0.02]">
                  <td className="max-w-[360px] truncate px-3 py-2"><Link href={`/tasks/${t.id}`} className="hover:text-accent">{t.title}</Link> <span className="text-[11px] text-subtle">· {t.kind}</span></td>
                  <td className="px-3 py-2">{t.assignee ? <span className="flex items-center gap-1.5"><Avatar name={t.assignee.name} src={t.assignee.avatarUrl} color={t.assignee.accentColor} size={20} />{t.assignee.name}</span> : <span className="text-subtle">—</span>}</td>
                  <td className="px-3 py-2 text-muted">{t.project?.name ?? "—"}</td>
                  <td className="px-3 py-2"><Badge tone={taskStatusMeta[t.status].tone}>{taskStatusMeta[t.status].label}</Badge></td>
                  <td className="px-3 py-2 text-subtle">{timeAgo(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setF({ ...f, page })} />}

      <Dialog open={open} onClose={() => setOpen(false)} title="New task" wide>
        <div className="grid gap-3 md:grid-cols-2">
          <Label className="md:col-span-2">Title<Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Label>
          <Label className="md:col-span-2">Description<Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Label>
          <Label>Assignee<Select value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}><option value="">Unassigned</option>{employees?.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.role.title}</option>)}</Select></Label>
          <Label>Kind<Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}</Select></Label>
          <Label>Project<Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">None</option>{projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Label>
          <Label>Priority<Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p}>{p}</option>)}</Select></Label>
          <Label hint="Optional — the job is delayed until then">Scheduled start<Input type="datetime-local" value={form.scheduledFor} onChange={(e) => setForm({ ...form, scheduledFor: e.target.value })} /></Label>
          <div className="space-y-2 pt-5 text-[12.5px]">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.requiresApproval} onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })} />Require my approval of the deliverable</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.autoStart} onChange={(e) => setForm({ ...form, autoStart: e.target.checked })} />Start immediately</label>
          </div>
          <div className="md:col-span-2"><Uploader compact onDone={(ids) => setFileIds((x) => [...x, ...ids])} />{fileIds.length > 0 && <p className="mt-1 text-[11px] text-success">{fileIds.length} file(s) attached</p>}</div>
        </div>
        <div className="mt-3"><ErrorNote error={err} /></div>
        <div className="mt-3 flex justify-end gap-2"><Button size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="primary" disabled={!form.title.trim()} onClick={create}>Create task</Button></div>
      </Dialog>
    </AppShell>
  );
}
