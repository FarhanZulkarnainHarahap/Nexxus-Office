"use client";

/**
 * Dock beside the 3D viewport: an icon rail toggles the dashboard panels (each icon matches its
 * panel's title icon — e.g. a hammer for Build Mode). Open panels stack in a full-height column
 * (at most DOCK_MAX_OPEN), so each one gets real space instead of a thin strip.
 */
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, Bot, FolderKanban, Hammer, ListChecks, Lock, Users, type LucideIcon } from "lucide-react";
import { useUI, type DockId } from "@/stores/ui";
import { useEmployees, useGuest, useTasks } from "@/services/queries";
import { PanelDockContext } from "@/components/ui/panel";
import { EmployeesPanel } from "./employees-panel";
import { ActivityFeed } from "./activity-feed";
import { ProjectsPanel } from "./projects-panel";
import { TasksPanel } from "./tasks-panel";
import { AICommandPanel } from "./ai-command-panel";
import { BuildModePanel } from "@/components/build-mode/build-mode-panel";
import { cn } from "@/lib/utils";

export const DOCK_ITEMS: { id: DockId; label: string; icon: LucideIcon; Panel: () => React.ReactNode }[] = [
  { id: "employees", label: "Employees", icon: Users, Panel: EmployeesPanel },
  { id: "activity", label: "Activity Feed", icon: Activity, Panel: ActivityFeed },
  { id: "projects", label: "Active Projects", icon: FolderKanban, Panel: ProjectsPanel },
  { id: "tasks", label: "My Tasks", icon: ListChecks, Panel: TasksPanel },
  { id: "ai", label: "AI Command", icon: Bot, Panel: AICommandPanel },
  { id: "build", label: "Build Mode", icon: Hammer, Panel: BuildModePanel },
];

/** Small live counts on the rail (real data only). */
function useBadges(): Partial<Record<DockId, { value: number; tone: "muted" | "warning" }>> {
  const { data: employees } = useEmployees();
  const { data: tasks } = useTasks("team");
  const online = employees?.filter((e) => e.state && e.state.status !== "OFFLINE").length ?? 0;
  const waiting = tasks?.filter((t) => t.status === "WAITING_INPUT" || t.status === "WAITING_APPROVAL").length ?? 0;
  return {
    ...(online ? { employees: { value: online, tone: "muted" as const } } : {}),
    ...(waiting ? { tasks: { value: waiting, tone: "warning" as const } } : {}),
  };
}

export function DockRail() {
  const open = useUI((s) => s.dock);
  const toggle = useUI((s) => s.toggleDock);
  const badges = useBadges();
  const guest = useGuest();
  return (
    <nav aria-label="Panels" className="flex shrink-0 flex-col items-center gap-1.5 rounded-[var(--radius-panel)] border border-line bg-card/80 p-1.5 backdrop-blur-xl max-xl:flex-row max-xl:justify-center">
      {DOCK_ITEMS.map(({ id, label, icon: Icon }) => {
        const active = open.includes(id);
        const badge = badges[id];
        if (guest && id !== "employees")
          return (
            <span key={id} title={`${label} — sign in to use`} aria-disabled className="relative grid size-10 cursor-not-allowed place-items-center rounded-lg text-subtle/40">
              <Icon className="size-[18px]" />
              <Lock className="absolute right-1 bottom-1 size-2.5" />
            </span>
          );
        return (
          <button
            key={id}
            type="button"
            onClick={() => toggle(id)}
            aria-pressed={active}
            aria-label={`${active ? "Close" : "Open"} ${label}`}
            title={label}
            className={cn(
              "relative grid size-10 place-items-center rounded-lg text-subtle transition-colors hover:bg-white/[0.06] hover:text-fg",
              active && "bg-primary/20 text-accent shadow-[inset_0_0_0_1px_rgba(139,92,246,0.45)] hover:bg-primary/25 hover:text-accent",
            )}
          >
            <Icon className="size-[18px]" />
            {badge && (
              <span
                className={cn(
                  "absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-[9.5px] leading-4 font-semibold tabular-nums",
                  badge.tone === "warning" ? "bg-warning text-black" : "bg-line text-fg",
                )}
              >
                {badge.value}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function DockPanels() {
  const open = useUI((s) => s.dock);
  const close = useUI((s) => s.closeDock);
  const openDock = useUI((s) => s.openDock);
  const buildMode = useUI((s) => s.buildMode);
  const guest = useGuest();
  // Entering Build Mode (sidebar, shortcut, placement) brings up its panel.
  useEffect(() => {
    if (buildMode) openDock("build");
  }, [buildMode, openDock]);

  const items = DOCK_ITEMS.filter((d) => open.includes(d.id) && (!guest || d.id === "employees")).sort((a, b) => open.indexOf(a.id) - open.indexOf(b.id));
  // The column appears/disappears in one step (no width animation), so the WebGL canvas is resized
  // once instead of on every animation frame.
  if (!items.length) return null;
  return (
    <div className="flex min-h-0 w-[clamp(300px,24vw,420px)] shrink-0 flex-col gap-3 max-xl:w-full max-xl:flex-row">
      <AnimatePresence initial={false}>
        {items.map(({ id, icon, Panel }) => (
          <motion.div
            key={id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-0 min-w-0 flex-1 flex-col max-xl:h-[360px] [&>section]:flex-1"
          >
            <PanelDockContext.Provider value={{ icon, onClose: () => close(id) }}>
              <Panel />
            </PanelDockContext.Provider>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
