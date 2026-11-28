"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Circle, CircleDashed, CircleX, Loader2, Pause, Play } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Badge, Empty, Skeleton } from "@/components/ui/misc";
import { useTaskAction, useTasks } from "@/services/queries";
import { taskStatusMeta } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { Task } from "@/types/api";

const priorityColor = { LOW: "bg-subtle", MEDIUM: "bg-accent", HIGH: "bg-warning", URGENT: "bg-danger" } as const;

function StatusIcon({ status }: { status: Task["status"] }) {
  if (status === "COMPLETED") return <CheckCircle2 className="size-4 text-success" />;
  if (status === "FAILED") return <CircleX className="size-4 text-danger" />;
  if (status === "RUNNING" || status === "QUEUED" || status === "PLANNING") return <Loader2 className="size-4 animate-spin text-accent" />;
  if (status === "CANCELLED" || status === "PAUSED") return <CircleDashed className="size-4 text-subtle" />;
  return <Circle className="size-4 text-subtle" />;
}

export function TasksPanel() {
  const [scope, setScope] = useState<"mine" | "team">("team");
  const { data, isLoading } = useTasks(scope);
  const action = useTaskAction();

  return (
    <Panel
      delay={0.2}
      title="My Tasks"
      actions={
        <div className="flex rounded-md bg-white/[0.05] p-0.5 text-[11px]" role="tablist">
          {(["mine", "team"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={scope === s} onClick={() => setScope(s)} className={cn("relative rounded px-2 py-0.5 font-medium capitalize", scope === s ? "text-white" : "text-subtle hover:text-fg")}>
              {scope === s && <motion.span layoutId="task-tab" className="absolute inset-0 rounded bg-primary/70" />}
              <span className="relative">{s === "mine" ? "Mine" : "Team"}</span>
            </button>
          ))}
        </div>
      }
      bodyClassName="overflow-y-auto px-2 pb-2"
    >
      {isLoading && <div className="space-y-2 px-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-6" />)}</div>}
      {data?.length === 0 && <Empty>{scope === "mine" ? "You haven't created any tasks yet." : "No tasks yet."}</Empty>}
      <ul className="space-y-0.5">
        {data?.map((t) => {
          const meta = taskStatusMeta[t.status];
          const canStart = t.status === "PENDING" || t.status === "FAILED" || t.status === "CANCELLED";
          const canPause = t.status === "RUNNING" || t.status === "QUEUED";
          const canResume = t.status === "PAUSED";
          return (
            <li key={t.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[0.03]" title={t.error ?? t.description}>
              <StatusIcon status={t.status} />
              <span className={cn("size-1.5 shrink-0 rounded-full", priorityColor[t.priority])} title={`${t.priority.toLowerCase()} priority`} />
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-[12px]", t.status === "COMPLETED" && "text-muted line-through decoration-subtle")}>{t.title}</span>
                <span className="block truncate text-[10.5px] text-subtle">{t.assignee?.name ?? "Unassigned"}</span>
              </span>
              <Badge tone={meta.tone} className="shrink-0">{meta.label}</Badge>
              {(canStart || canPause || canResume) && (
                <button
                  disabled={action.isPending || !t.assignee}
                  onClick={() => action.mutate({ id: t.id, action: canPause ? "pause" : canResume ? "resume" : "start" })}
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-subtle opacity-0 transition-all group-hover:opacity-100 hover:bg-primary/20 hover:text-accent focus-visible:opacity-100 disabled:opacity-30"
                  aria-label={canPause ? "Pause task" : canResume ? "Resume task" : "Start task"}
                  title={canPause ? "Pause" : canResume ? "Resume" : "Run with assigned employee"}
                >
                  {canPause ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {action.error && <p className="px-2 pt-1 text-[11px] text-danger">{action.error.message}</p>}
    </Panel>
  );
}
