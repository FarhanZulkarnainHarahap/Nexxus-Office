"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty, Progress, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dialog, ErrorNote, Input, Label, Select, Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useEmployees, useProjects } from "@/services/queries";
import type { Project } from "@/types/api";

const STATUS = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;

export default function ProjectsPage() {
  const { data, isLoading } = useProjects();
  const { data: employees } = useEmployees();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", plan: true });
  const [err, setErr] = useState<unknown>(null);
  const qc = useQueryClient();
  const pm = employees?.find((e) => e.role.key === "project-manager");
  const list = (data ?? []).filter((p) => (!status || p.status === status) && p.name.toLowerCase().includes(q.toLowerCase()));

  const create = async () => {
    setErr(null);
    try {
      const p = await api<Project>("/projects", { method: "POST", body: { name: form.name, description: form.description } });
      if (form.plan && pm) {
        await api("/tasks", { method: "POST", body: { title: `Plan: ${form.name}`, description: form.description, kind: "project_plan", projectId: p.id, assigneeId: pm.id, autoStart: true } });
      }
      setOpen(false);
      setForm({ name: "", description: "", plan: true });
      await qc.invalidateQueries();
    } catch (e) {
      setErr(e);
    }
  };

  return (
    <AppShell title="Projects" subtitle="Progress is computed from completed tasks only." actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}>New project</Button>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder="Search projects" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" aria-label="Search projects" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-[180px]" aria-label="Filter by status">
          <option value="">All statuses</option>
          {STATUS.map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}
        </Select>
      </div>
      {isLoading && <Skeleton className="h-24" />}
      {data && !list.length && <Empty>No projects yet — create one and let the Project Manager plan it.</Empty>}
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className="rounded-xl border border-line bg-card/70 p-4 hover:border-accent/50">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[14px] font-semibold">{p.name}</span>
              <Badge tone={p.status === "COMPLETED" ? "success" : p.status === "ACTIVE" ? "primary" : "muted"}>{p.status.replace("_", " ").toLowerCase()}</Badge>
            </div>
            <p className="mt-1 line-clamp-2 text-[12px] text-muted">{p.description || "—"}</p>
            <Progress value={p.progress} className="mt-3" />
            <div className="mt-1 text-[11px] text-subtle">{p.completedCount}/{p.taskCount} tasks · {p.progress}%</div>
          </Link>
        ))}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="New project">
        <div className="space-y-3">
          <Label>Name<Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Label>
          <Label>Brief / requirements<Textarea rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Label>
          <label className="flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" checked={form.plan} disabled={!pm} onChange={(e) => setForm({ ...form, plan: e.target.checked })} />
            Let the Project Manager plan and delegate it {pm ? `(${pm.name})` : "(no PM employee)"} — requires a configured AI provider
          </label>
          <ErrorNote error={err} />
          <div className="flex justify-end gap-2"><Button size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="primary" disabled={!form.name.trim()} onClick={create}>Create</Button></div>
        </div>
      </Dialog>
    </AppShell>
  );
}
