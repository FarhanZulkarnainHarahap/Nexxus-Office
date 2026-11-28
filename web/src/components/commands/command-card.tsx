"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Badge } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { useUI } from "@/stores/ui";
import type { Command, EmployeeRun } from "@/services/commands";

const RUN_TONE: Record<EmployeeRun["status"], "muted" | "primary" | "success" | "warning" | "danger"> = {
  PENDING: "muted", ACCEPTED: "primary", NAVIGATING: "primary", ARRIVED: "success", COMPLETED: "success", BLOCKED: "warning", FAILED: "danger", CANCELLED: "muted",
};
const CMD_TONE: Record<Command["status"], "muted" | "primary" | "success" | "warning" | "danger"> = {
  PENDING: "muted", IN_PROGRESS: "primary", COMPLETED: "success", PARTIAL: "warning", FAILED: "danger", CANCELLED: "muted",
};

/** Live execution tracker of one CEO command: every employee's real status (arrival is reported by the 3D office). */
export function CommandCard({ command }: { command: Command }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = async (path: "cancel" | "retry") => {
    setBusy(true);
    try { await api(`/commands/${command.id}/${path}`, { method: "POST", body: {} }); await qc.invalidateQueries({ queryKey: ["commands"] }); } finally { setBusy(false); }
  };
  const active = command.status === "IN_PROGRESS" || command.status === "PENDING";
  const retryable = command.employees.some((r) => ["BLOCKED", "FAILED", "CANCELLED"].includes(r.status));
  const done = command.employees.filter((r) => r.status === "COMPLETED" || r.status === "ARRIVED").length;
  return (
    <div className="rounded-lg border border-line bg-card/60 p-2.5 text-[12px]" data-testid="command-card">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium capitalize">{command.action.replace(/_/g, " ")}</span>
        <Badge tone={CMD_TONE[command.status]}>{command.status.replace("_", " ").toLowerCase()}</Badge>
      </div>
      <p className="mt-0.5 truncate text-[11px] text-subtle" title={command.text}>“{command.text}” · {command.source} · {timeAgo(command.createdAt)} · {done}/{command.employees.length} done</p>
      <ul className="mt-2 space-y-1">
        {command.employees.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            <Avatar name={r.employee.name} src={r.employee.avatarUrl} size={18} />
            <span className="min-w-0 flex-1 truncate">{r.employee.name}{r.reason && <span className="text-subtle"> — {r.reason}</span>}</span>
            <Badge tone={RUN_TONE[r.status]}>{r.status.toLowerCase()}</Badge>
            <button type="button" className="text-[10.5px] text-accent hover:underline" onClick={() => { useUI.getState().selectEmployee(r.employeeId); router.push("/"); }}>Show</button>
          </li>
        ))}
      </ul>
      {(active || retryable) && (
        <div className="mt-2 flex gap-1.5">
          {active && <Button size="sm" variant="ghost" disabled={busy} onClick={() => act("cancel")}>Cancel</Button>}
          {retryable && <Button size="sm" variant="outline" disabled={busy} onClick={() => act("retry")}>Retry blocked</Button>}
        </div>
      )}
    </div>
  );
}
