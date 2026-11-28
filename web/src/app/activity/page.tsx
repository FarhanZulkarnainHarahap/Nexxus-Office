"use client";

import { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { timeAgo } from "@/lib/utils";
import { useActivityPage, useEmployees } from "@/services/queries";
import type { ActivityItem } from "@/types/api";

const KINDS = [["", "All events"], ["task.", "Tasks"], ["approval.", "Approvals"], ["agent.", "Agent collaboration"]] as const;

export default function ActivityPage() {
  const [employeeId, setEmployeeId] = useState("");
  const [kind, setKind] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors.at(-1);
  const { data, isLoading } = useActivityPage({ employeeId, kind, before });
  const { data: employees } = useEmployees();
  const reset = (fn: () => void) => { fn(); setCursors([]); };
  return (
    <AppShell title="Activity" subtitle="Persisted events only — real execution, approvals and agent collaboration.">
      <div className="mb-3 flex flex-wrap gap-2">
        <Select value={employeeId} onChange={(e) => reset(() => setEmployeeId(e.target.value))} className="max-w-[220px]" aria-label="Employee"><option value="">All employees</option>{employees?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>
        <Select value={kind} onChange={(e) => reset(() => setKind(e.target.value))} className="max-w-[220px]" aria-label="Kind">{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      </div>
      {isLoading && <Skeleton className="h-60" />}
      {data && !data.length && <Empty>No events{before ? " before this point" : ""}.</Empty>}
      <ul className="space-y-1.5">
        {data?.map((a: ActivityItem) => (
          <li key={a.id} className="flex items-start gap-3 rounded-lg border border-line/60 bg-card/50 px-3 py-2 text-[13px]">
            <Badge tone={a.kind.includes("failed") || a.kind.includes("rejected") ? "danger" : a.kind.includes("completed") || a.kind.includes("granted") ? "success" : a.kind.startsWith("approval") || a.kind.includes("input") ? "warning" : "primary"}>{a.kind}</Badge>
            <span className="min-w-0 flex-1">{a.taskId ? <Link href={`/tasks/${a.taskId}`} className="hover:text-accent">{a.message}</Link> : a.message}</span>
            {a.simulated && <Badge>simulated</Badge>}
            <span className="shrink-0 text-[11px] text-subtle">{timeAgo(a.createdAt)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        {cursors.length > 0 && <Button size="sm" onClick={() => setCursors(cursors.slice(0, -1))}>Newer</Button>}
        {data && data.length === 40 && <Button size="sm" onClick={() => setCursors([...cursors, data.at(-1)!.createdAt])}>Older</Button>}
      </div>
    </AppShell>
  );
}
