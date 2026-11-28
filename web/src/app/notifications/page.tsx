"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { useNotifications } from "@/services/queries";

export default function NotificationsPage() {
  const { data, isLoading } = useNotifications();
  const qc = useQueryClient();
  const markAll = async () => { await api("/notifications/read", { method: "POST", body: {} }); await qc.invalidateQueries({ queryKey: ["notifications"] }); };
  return (
    <AppShell title="Notifications" subtitle={data ? `${data.unread} unread` : undefined} actions={<Button size="sm" disabled={!data?.unread} onClick={markAll}>Mark all read</Button>}>
      {isLoading && <Skeleton className="h-40" />}
      {data && !data.items.length && <Empty>You&apos;re all caught up.</Empty>}
      <ul className="space-y-1.5">
        {data?.items.map((n) => (
          <li key={n.id} className={`rounded-lg border px-3 py-2 text-[13px] ${n.readAt ? "border-line/50 bg-card/40" : "border-accent/40 bg-primary/10"}`}>
            <div className="flex items-center justify-between gap-2"><span className="font-medium">{n.title}</span><span className="text-[11px] text-subtle">{timeAgo(n.createdAt)}</span></div>
            {n.body && <p className="mt-0.5 text-[12.5px] whitespace-pre-wrap text-muted">{n.body}</p>}
            <div className="mt-1 flex items-center gap-2"><Badge>{n.kind}</Badge>{(n as { link?: string }).link && <Link href={(n as { link?: string }).link!} className="text-[12px] text-accent">Open</Link>}</div>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
