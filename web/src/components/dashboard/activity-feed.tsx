"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, CircleAlert, MessageSquare, Play, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Empty, Skeleton } from "@/components/ui/misc";
import { useActivity } from "@/services/queries";
import { timeAgo } from "@/lib/utils";

const kindIcon: Record<string, { icon: LucideIcon; color: string }> = {
  "task.created": { icon: Sparkles, color: "#A78BFA" },
  "task.started": { icon: Play, color: "#8B5CF6" },
  "task.completed": { icon: CheckCircle2, color: "#22C55E" },
  "task.failed": { icon: CircleAlert, color: "#EF4444" },
  "approval.requested": { icon: ShieldCheck, color: "#F59E0B" },
  "approval.granted": { icon: ShieldCheck, color: "#22C55E" },
  "approval.rejected": { icon: ShieldCheck, color: "#EF4444" },
};

export function ActivityFeed() {
  const { data, isLoading } = useActivity();
  return (
    <Panel delay={0.1} title="Activity Feed" bodyClassName="overflow-y-auto px-3 pb-3">
      {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="mb-2 h-9 w-full" />)}
      {data && data.length === 0 && <Empty>No activity yet. Start a task or send a command — real work from your AI employees will appear here.</Empty>}
      <ul className="space-y-1">
        <AnimatePresence initial={false}>
          {data?.map((a) => {
            const meta = kindIcon[a.kind] ?? { icon: MessageSquare, color: "#A7A1B8" };
            const Icon = meta.icon;
            return (
              <motion.li
                key={a.id}
                layout
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="flex gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-white/[0.03]"
              >
                <span className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-md" style={{ background: `${meta.color}22`, color: meta.color }}>
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[12px] leading-snug text-fg/90">{a.message}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-subtle">
                    {timeAgo(a.createdAt)}
                    {a.simulated && <span className="rounded bg-white/5 px-1">simulated</span>}
                  </span>
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </Panel>
  );
}
