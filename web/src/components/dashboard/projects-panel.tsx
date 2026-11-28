"use client";

import { Panel } from "@/components/ui/panel";
import { Badge, Empty, Progress, Skeleton } from "@/components/ui/misc";
import { useProjects } from "@/services/queries";
import type { ProjectStatus } from "@/types/api";

const statusTone: Record<ProjectStatus, "muted" | "primary" | "success" | "warning" | "danger"> = {
  PLANNING: "muted",
  ACTIVE: "primary",
  ON_HOLD: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
};

export function ProjectsPanel() {
  const { data, isLoading } = useProjects();
  return (
    <Panel delay={0.15} title="Active Projects" actions={<span className="text-[11px] text-subtle">{data?.length ?? 0}</span>} bodyClassName="overflow-y-auto px-4 pb-3">
      {isLoading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-7" />)}</div>}
      {data?.length === 0 && <Empty>No projects yet.</Empty>}
      <ul className="space-y-3">
        {data?.map((p) => (
          <li key={p.id} title={p.description}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[12.5px] font-medium">{p.name}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <Badge tone={statusTone[p.status]}>{p.status.replace("_", " ").toLowerCase()}</Badge>
                <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-muted">{p.progress}%</span>
              </span>
            </div>
            <Progress value={p.progress} tone={p.progress === 100 ? "success" : "primary"} />
            <div className="mt-1 text-[10.5px] text-subtle">
              {p.completedCount}/{p.taskCount} tasks complete
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
