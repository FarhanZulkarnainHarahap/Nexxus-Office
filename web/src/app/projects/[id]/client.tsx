"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Progress, Skeleton } from "@/components/ui/misc";
import { Card, Select } from "@/components/ui/form";
import { Uploader } from "@/components/app/uploader";
import { api } from "@/lib/api";
import { downloadFile, useFiles, useProject, useProjectTasks } from "@/services/queries";
import { taskStatusMeta } from "@/lib/status";

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: p, isLoading } = useProject(id);
  const { data: tasks } = useProjectTasks(id);
  const { data: files } = useFiles({ projectId: id, page: 1 });
  const qc = useQueryClient();
  if (isLoading || !p) return <AppShell title="Project">{isLoading ? <Skeleton className="h-40" /> : <Empty>Not found.</Empty>}</AppShell>;
  const roots = (tasks ?? []).filter((t) => !t.parentId || !(tasks ?? []).some((x) => x.id === t.parentId));
  const children = (pid: string) => (tasks ?? []).filter((t) => t.parentId === pid);
  const row = (t: NonNullable<typeof tasks>[number], depth = 0) => (
    <li key={t.id}>
      <div className="flex items-center gap-2 py-1.5 text-[13px]" style={{ paddingLeft: depth * 18 }}>
        {t.assignee && <Avatar name={t.assignee.name} src={t.assignee.avatarUrl} color={t.assignee.accentColor} size={20} />}
        <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate hover:text-accent">{t.title}</Link>
        <Badge tone={taskStatusMeta[t.status].tone}>{taskStatusMeta[t.status].label}</Badge>
      </div>
      <ul>{children(t.id).map((c) => row(c, depth + 1))}</ul>
    </li>
  );
  return (
    <AppShell title={p.name} subtitle={p.description} actions={<Link href="/projects" className="text-[12px] text-muted hover:text-fg">← Projects</Link>}>
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card title="Tasks">
          <Progress value={p.progress} />
          <div className="mt-1 mb-3 text-[11px] text-subtle">{p.completedCount}/{p.taskCount} complete</div>
          {tasks?.length ? <ul>{roots.map((t) => row(t))}</ul> : <Empty>No tasks yet.</Empty>}
        </Card>
        <div className="space-y-4">
          <Card title="Status">
            <Select value={p.status} onChange={async (e) => { await api(`/projects/${p.id}`, { method: "PATCH", body: { status: e.target.value } }); await qc.invalidateQueries(); }}>
              {["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"].map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}
            </Select>
          </Card>
          <Card title="Project files">
            <Uploader extra={{ projectId: p.id }} compact />
            <ul className="mt-3 space-y-1">
              {files?.items.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <button className="truncate text-left hover:text-accent" onClick={() => void downloadFile(f)}>{f.name}</button>
                  <Badge tone={f.kind === "deliverable" ? "success" : "muted"}>{f.kind}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
