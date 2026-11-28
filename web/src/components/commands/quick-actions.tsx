"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { issueCommand, type CommandAction } from "@/services/commands";

const ACTIONS: { action: CommandAction; label: string }[] = [
  { action: "recall_office", label: "Call everyone to office" },
  { action: "return_workstations", label: "Return to workstations" },
  { action: "meeting", label: "Start company meeting" },
  { action: "break", label: "Everyone take a break" },
  { action: "end_shift", label: "End working day" },
  { action: "resume", label: "Resume autonomous schedule" },
];

/** Employee recall system (phase 106): structured commands, executed and tracked like typed ones. */
export function QuickActions({ employeeIds }: { employeeIds?: string[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<CommandAction | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (action: CommandAction) => {
    setBusy(action);
    setErr(null);
    try {
      await issueCommand({ action, employeeIds, source: "quick-action" });
      await qc.invalidateQueries({ queryKey: ["commands"] });
      await qc.invalidateQueries({ queryKey: ["world-clock"] });
    } catch (e) { setErr(e instanceof Error ? e.message : "Command failed"); } finally { setBusy(null); }
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5">
        {ACTIONS.map((a) => (
          <Button key={a.action} size="sm" variant={a.action === "recall_office" ? "primary" : "secondary"} disabled={busy !== null} onClick={() => run(a.action)} className="justify-start text-[11.5px]">
            {busy === a.action ? "…" : a.label}
          </Button>
        ))}
      </div>
      {err && <p className="mt-1 text-[11px] text-danger">{err}</p>}
    </div>
  );
}
