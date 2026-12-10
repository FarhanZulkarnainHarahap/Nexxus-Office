"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { taskStatusMeta } from "@/lib/status";
import { downloadFile, useCommunications, useSubtasks, useTask, useTaskFiles, useTaskLogs } from "@/services/queries";
import { useTaskInteractions } from "@/services/queries";
import { DynamicInteractionForm } from "@/components/task/dynamic-interaction-form";

export default function TaskDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: t, isLoading } = useTask(id);
  const { data: logs } = useTaskLogs(id);
  const { data: files } = useTaskFiles(id);
  const { data: subs } = useSubtasks(id);
  const { data: comms } = useCommunications(id);
  const { data: interactions } = useTaskInteractions(id);
  const qc = useQueryClient();
  const [answer, setAnswer] = useState("");
  const [approvalNote, setApprovalNote] = useState("");
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (isLoading || !t) return <AppShell title="Task">{isLoading ? <Skeleton className="h-40" /> : <Empty>Not found.</Empty>}</AppShell>;
  const act = async (path: string, body?: unknown) => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/tasks/${t.id}/${path}`, { method: "POST", body });
      await qc.invalidateQueries({ queryKey: ["tasks"] });
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  const s = t.status;
  const meta = taskStatusMeta[s];
  return (
    <AppShell title={t.title} subtitle={`${t.kind.replace("_", " ")} · ${t.project?.name ?? "no project"}`} actions={<Link href="/tasks" className="text-[12px] text-muted hover:text-fg">← Tasks</Link>}>
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card title="Overview" actions={<Badge tone={meta.tone}>{meta.label}</Badge>}>
            <p className="text-[13px] whitespace-pre-wrap text-fg/90">{t.description || "—"}</p>
            {t.error && <p className="mt-2 rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{t.error}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {["PENDING", "FAILED", "CANCELLED"].includes(s) && <Button size="sm" variant="primary" disabled={busy || !t.assignee} onClick={() => act("start")}>Run</Button>}
              {["QUEUED", "RUNNING", "PLANNING"].includes(s) && <Button size="sm" disabled={busy} onClick={() => act("pause")}>Pause</Button>}
              {s === "PAUSED" && <Button size="sm" variant="primary" disabled={busy} onClick={() => act("resume")}>Resume</Button>}
              {!["COMPLETED", "CANCELLED", "FAILED"].includes(s) && <Button size="sm" disabled={busy} onClick={() => act("cancel")}>Cancel</Button>}
            </div>
            <div className="mt-2"><ErrorNote error={err} /></div>
          </Card>
          {s === "WAITING_APPROVAL" && <Card title="Review and approval"><Textarea rows={3} value={approvalNote} onChange={event => setApprovalNote(event.target.value)} placeholder="Review note or required changes…" /><div className="mt-2 flex flex-col gap-2 sm:flex-row"><Button size="sm" variant="primary" disabled={busy} onClick={() => act("approve", { approved: true, note: approvalNote || undefined })}>Approve deliverable</Button><Button size="sm" disabled={busy} onClick={() => act("approve", { approved: false, note: approvalNote || undefined })}>Reject with feedback</Button></div></Card>}
          {s === "WAITING_INPUT" && (
            <Card title="The employee needs your input">
              {interactions?.find(item => item.status === "PENDING" || item.status === "DRAFT") ? <DynamicInteractionForm request={interactions.find(item => item.status === "PENDING" || item.status === "DRAFT")!} onSubmitted={async () => { await qc.invalidateQueries({ queryKey: ["tasks"] }); }} /> : <><Textarea rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answers…" /><Button className="mt-2" size="sm" variant="primary" disabled={!answer.trim() || busy} onClick={() => act("input", { answer }).then(() => setAnswer(""))}>Send & continue</Button></>}
            </Card>
          )}
          {subs && subs.length > 0 && (
            <Card title={`Delegated subtasks (${subs.length})`}>
              <ul className="divide-y divide-line/60">
                {subs.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-1.5 text-[13px]">
                    {c.assignee && <Avatar name={c.assignee.name} src={c.assignee.avatarUrl} color={c.assignee.accentColor} size={20} />}
                    <Link href={`/tasks/${c.id}`} className="min-w-0 flex-1 truncate hover:text-accent">{c.title}</Link>
                    {c.dependsOn.length > 0 && <span className="text-[11px] text-subtle">after {c.dependsOn.length}</span>}
                    <Badge tone={taskStatusMeta[c.status].tone}>{taskStatusMeta[c.status].label}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Execution log">
            {logs?.length ? (
              <ol className="space-y-1 font-mono text-[11.5px]">
                {logs.map((l) => <li key={l.id} className={l.level === "error" ? "text-danger" : "text-muted"}><span className="text-subtle">{new Date(l.createdAt).toLocaleTimeString()}</span> {l.message}</li>)}
              </ol>
            ) : <Empty>No log entries yet.</Empty>}
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Deliverables">
            {files?.length ? (
              <ul className="space-y-1.5">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate">{f.name} <span className="text-subtle">· {(f.sizeBytes / 1024).toFixed(1)} KB</span></span>
                    <Button size="icon-sm" variant="ghost" aria-label={`Download ${f.name}`} onClick={() => void downloadFile(f)}><Download className="size-3.5" /></Button>
                  </li>
                ))}
              </ul>
            ) : <Empty>No deliverables — they appear only after real execution produces files.</Empty>}
          </Card>
          <Card title="Agent communication">
            {comms?.length ? comms.map((c) => (
              <div key={c.id} className="border-b border-line/50 py-2 text-[12.5px]">
                <div className="text-[11px] text-subtle">{c.from.name} → {c.to.name} · {c.kind} · {timeAgo(c.createdAt)}</div>
                <p className="line-clamp-3 whitespace-pre-wrap">{c.content}</p>
              </div>
            )) : <Empty>No messages between employees for this task.</Empty>}
          </Card>
          <Card title="Details">
            <dl className="grid grid-cols-2 gap-y-1 text-[12px]"><dt className="text-subtle">Assignee</dt><dd>{t.assignee?.name ?? "—"}</dd><dt className="text-subtle">Priority</dt><dd>{t.priority}</dd><dt className="text-subtle">Approval</dt><dd>{t.requiresApproval ? "required" : "not required"}</dd><dt className="text-subtle">Scheduled</dt><dd>{t.scheduledFor ? new Date(t.scheduledFor).toLocaleString() : "—"}</dd><dt className="text-subtle">Updated</dt><dd>{timeAgo(t.updatedAt)}</dd></dl>
            {t.parentId && <Link href={`/tasks/${t.parentId}`} className="mt-2 block text-[12px] text-accent">↑ Parent task</Link>}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
