"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronRight } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Avatar, Skeleton, StatusDot, Empty } from "@/components/ui/misc";
import { useEmployees } from "@/services/queries";
import { employeeStatusMeta } from "@/lib/status";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";

export function EmployeesPanel() {
  const { data, isLoading, isError } = useEmployees();
  const selected = useUI((s) => s.selectedEmployeeId);
  const select = useUI((s) => s.selectEmployee);
  const online = data?.filter((e) => e.state && e.state.status !== "OFFLINE").length ?? 0;

  return (
    <Panel
      delay={0.05}
      title={
        <span>
          Employees <span className="text-muted">({data?.length ?? "–"})</span>
        </span>
      }
      actions={<span className="text-[11px] text-subtle">{online} online</span>}
      bodyClassName="overflow-y-auto px-2 pb-2"
    >
      {isLoading &&
        Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-2">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
        ))}
      {isError && <Empty>Couldn&apos;t load employees.</Empty>}
      <ul className="space-y-0.5">
        {data?.map((e) => {
          const status = e.state?.status ?? "OFFLINE";
          const meta = employeeStatusMeta[status];
          const isSel = selected === e.id;
          const activity = e.currentTask?.title ?? e.state?.activityLabel ?? meta.label;
          return (
            <li key={e.id}>
              <button
                onClick={() => select(isSel ? null : e.id)}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-lg px-2 py-[7px] text-left transition-colors",
                  isSel ? "bg-primary/15 ring-1 ring-primary/40" : "hover:bg-white/[0.04]",
                )}
              >
                <Avatar name={e.name} src={e.avatarUrl} color={e.accentColor} size={30} ring={isSel} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[12.5px] font-semibold">{e.role.title.replace(/ \/.*$/, "")}</span>
                  </span>
                  <span className="block truncate text-[11px] text-subtle">
                    {e.name} ·{" "}
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={activity} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn(status === "WORKING" && "text-accent")}>
                        {activity}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </span>
                <span title={meta.label} className="flex items-center">
                  <StatusDot tone={meta.tone === "primary" ? "success" : meta.tone} pulse={status === "WORKING"} />
                </span>
                <ChevronRight className="size-3.5 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
