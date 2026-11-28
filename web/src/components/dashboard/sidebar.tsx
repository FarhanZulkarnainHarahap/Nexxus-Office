"use client";

import { AnimatePresence, motion } from "motion/react";
import { Activity, Bell, Lock, LogIn, Bot, Building2, Clock, ChevronsLeft, ChevronsRight, FolderKanban, FolderOpen, Hammer, ListChecks, MessagesSquare, Settings, Settings2, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui";
import { useGuest, useMe } from "@/services/queries";
import { Progress, Skeleton } from "@/components/ui/misc";
import { HQIllustration } from "./hq-illustration";

type NavItem = { id: string; label: string; icon: React.ComponentType<{ className?: string }>; href: string };

const NAV: NavItem[] = [
  { id: "office", label: "Office", icon: Building2, href: "/" },
  { id: "employees", label: "Employees", icon: Users, href: "/employees" },
  { id: "projects", label: "Projects", icon: FolderKanban, href: "/projects" },
  { id: "tasks", label: "Tasks", icon: ListChecks, href: "/tasks" },
  { id: "build", label: "Build Mode", icon: Hammer, href: "/?build=1" },
  { id: "activity", label: "Activity", icon: Activity, href: "/activity" },
  { id: "files", label: "Files", icon: FolderOpen, href: "/files" },
  { id: "chat", label: "Group Chat", icon: MessagesSquare, href: "/chat" },
  { id: "schedule", label: "Work Schedule", icon: Clock, href: "/schedule" },
  { id: "notifications", label: "Notifications", icon: Bell, href: "/notifications" },
  { id: "ai", label: "AI Settings", icon: Bot, href: "/ai-settings" },
  { id: "company", label: "Company", icon: Settings2, href: "/company" },
  { id: "settings", label: "Settings", icon: Settings, href: "/settings" },
];

/** XP needed to go from `level` to `level + 1`. */
const xpForLevel = (level: number) => 500 + (level - 1) * 250;

export function Sidebar() {
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const toggle = useUI((s) => s.toggleSidebar);
  const buildMode = useUI((s) => s.buildMode);
  const setBuildMode = useUI((s) => s.setBuildMode);
  const { data: me } = useMe();
  const guest = useGuest();
  const pathname = usePathname();
  const router = useRouter();
  const active = pathname === "/" ? (buildMode ? "build" : "office") : (NAV.find((n) => n.href !== "/" && pathname.startsWith(n.href))?.id ?? "");

  return (
    <motion.aside
      animate={{ width: collapsed ? 72 : 228 }}
      transition={{ type: "spring", stiffness: 380, damping: 36 }}
      className="relative z-20 flex h-full shrink-0 flex-col overflow-hidden rounded-[var(--radius-panel)] border border-line bg-sidebar/95"
    >
      <div className={cn("flex items-center px-4 pt-5 pb-4", collapsed ? "justify-center" : "justify-between")}>
        <div className="flex min-w-0 flex-col">
          <span className="bg-gradient-to-r from-[#c4b5fd] to-primary bg-clip-text text-[22px] leading-none font-extrabold tracking-[0.06em] text-transparent">{collapsed ? "N" : "NEXXUS"}</span>
          {!collapsed && <span className="mt-1 text-[10.5px] font-medium tracking-wide text-subtle">Virtual AI Office</span>}
        </div>
      </div>

      <nav className="flex min-h-0 flex-col gap-0.5 overflow-y-auto px-3" aria-label="Main">
        {NAV.map((item) => {
          const isActive = item.id === active;
          const Icon = item.icon;
          // Public viewer: only the office is usable; everything else is locked behind sign-in.
          if (guest && item.id !== "office")
            return (
              <Link key={item.id} href="/login" title={`${item.label} — sign in to use`} aria-disabled className={cn("flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-subtle/60 hover:bg-white/[0.03]", collapsed && "justify-center px-0")}>
                <Icon className="size-[17px] shrink-0 opacity-50" />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && <Lock className="size-3 shrink-0" />}
              </Link>
            );
          return (
            <Link
              key={item.id}
              href={item.href}
              title={item.label}
              onClick={(e) => {
                if (item.id === "build" || item.id === "office") {
                  e.preventDefault();
                  setBuildMode(item.id === "build" ? !(pathname === "/" && buildMode) : false);
                  if (pathname !== "/") router.push("/");
                }
              }}
              className={cn(
                "group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors",
                collapsed && "justify-center px-0",
                isActive ? "text-white" : "text-muted hover:bg-white/[0.04] hover:text-fg",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-primary to-[#7c4ff0] shadow-[0_8px_24px_-10px_rgb(139_92_246/0.9)]"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <Icon className="relative size-[17px] shrink-0" />
              {!collapsed && <span className="relative truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto px-3 pb-3">
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="overflow-hidden rounded-xl border border-line bg-card/70"
            >
              <HQIllustration className="h-[92px] w-full" />
              <div className="space-y-2 px-3 pt-1 pb-3">
                {guest ? (
                  <>
                    <p className="text-[12px] text-muted">You are viewing the office as a guest.</p>
                    <Link href="/login" className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary text-[12.5px] font-medium text-white"><LogIn className="size-3.5" />Sign in</Link>
                  </>
                ) : me ? (
                  <>
                    <div className="flex items-baseline justify-between">
                      <span className="truncate text-[13px] font-semibold">{me.company.name}</span>
                      <span className="text-[11px] font-semibold text-accent">Lv {me.company.level}</span>
                    </div>
                    <Progress value={(me.company.xp / xpForLevel(me.company.level)) * 100} />
                    <div className="flex justify-between text-[10.5px] text-subtle">
                      <span>{me.company.xp.toLocaleString()} XP</span>
                      <span>{xpForLevel(me.company.level).toLocaleString()} XP</span>
                    </div>
                  </>
                ) : (
                  <>
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-1.5 w-full" />
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button
          onClick={toggle}
          className="mt-2 flex h-8 w-full items-center justify-center gap-2 rounded-lg text-xs text-subtle transition-colors hover:bg-white/[0.04] hover:text-fg"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </div>
    </motion.aside>
  );
}
