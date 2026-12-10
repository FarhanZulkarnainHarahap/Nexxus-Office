"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Operation = { id: string; key: string; kind: string; status: string; attempt: number; maxAttempts: number; error: string | null; completedAt: string | null; updatedAt: string; dependencies: { dependsOnId: string }[] };
const tone: Record<string, string> = { SUCCEEDED: "text-success", FAILED: "text-danger", RECONCILE_REQUIRED: "text-warning", RUNNING: "text-accent", WAITING_INPUT: "text-warning", WAITING_APPROVAL: "text-warning" };

/** Database-backed operation history. It never invents percentage progress. */
export function OperationActivityCard({ taskId }: { taskId: string }) {
  const [items, setItems] = useState<Operation[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void api<{ items: Operation[] }>(`/tasks/${taskId}/operations`).then(result => { if (live) setItems(result.items); }).catch(() => undefined);
    load();
    const timer = setInterval(load, 5000);
    return () => { live = false; clearInterval(timer); };
  }, [taskId]);
  if (!items.length) return null;
  return <section className="mt-2 rounded-lg border border-line bg-card/70 p-2" aria-label="Execution operations">
    <div className="mb-1 flex items-center justify-between"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Execution history</p><Link href={`/tasks/${taskId}`} className="text-[10px] text-accent">Open task</Link></div>
    <ol className="space-y-1">{items.map(operation => <li key={operation.id} className="flex items-start gap-2 text-[10px]"><span className={`mt-1 size-1.5 shrink-0 rounded-full bg-current ${tone[operation.status] ?? "text-subtle"}`} /><span className="min-w-0 flex-1"><span className="font-medium">{operation.kind}</span><span className={`ml-1 ${tone[operation.status] ?? "text-subtle"}`}>{operation.status.replaceAll("_", " ")}</span>{operation.attempt > 0 && <span className="ml-1 text-subtle">attempt {operation.attempt}/{operation.maxAttempts}</span>}{operation.error && <span className="block truncate text-danger">{operation.error}</span>}</span></li>)}</ol>
  </section>;
}
