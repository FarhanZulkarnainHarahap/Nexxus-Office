"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Box, ChevronDown, LogOut, MapPin, Moon, Move3d, PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, RotateCw, Sun, SunMoon, ZoomIn, ZoomOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Avatar, OWNER_AVATAR, StatusDot } from "@/components/ui/misc";
import { cn, timeAgo } from "@/lib/utils";
import { logout } from "@/lib/api";
import { useUI } from "@/stores/ui";
import { useAuth } from "@/stores/auth";
import { useAddFloor, useGuest, useNotifications, useOffices } from "@/services/queries";
import Link from "next/link";
import type { RealtimeStatus } from "@/hooks/useRealtime";

const subscribeClock = (cb: () => void) => {
  const t = setInterval(cb, 5_000);
  return () => clearInterval(t);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

function Clock() {
  const minute = useSyncExternalStore(subscribeClock, minuteNow, () => null);
  if (minute === null) return <span className="w-[132px]" />;
  const now = new Date(minute * 60_000);
  return (
    <div className="flex flex-col items-end leading-tight tabular-nums">
      <span className="text-[13px] font-semibold">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
      <span className="text-[10.5px] text-subtle">{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
    </div>
  );
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOut]);
}

function Dropdown({ open, children, className }: { open: boolean; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.16 }}
          className={cn("absolute top-full z-50 mt-2 overflow-hidden rounded-xl border border-line-strong bg-[#1b1630]/95 shadow-2xl backdrop-blur-xl", className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const { data } = useNotifications();
  return (
    <div ref={ref} className="relative">
      <Button variant="ghost" size="icon" aria-label="Notifications" onClick={() => setOpen((o) => !o)}>
        <Bell className="size-[17px]" />
        {!!data?.unread && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger ring-2 ring-card" />}
      </Button>
      <Dropdown open={open} className="right-0 w-80">
        <div className="border-b border-line px-4 py-2.5 text-[13px] font-semibold">Notifications</div>
        <div className="max-h-80 overflow-y-auto">
          {data?.items.length ? (
            data.items.map((n) => (
              <div key={n.id} className="border-b border-line/60 px-4 py-2.5 last:border-0">
                <div className="text-[12.5px] font-medium">{n.title}</div>
                {n.body && <div className="mt-0.5 text-xs text-muted">{n.body}</div>}
                <div className="mt-1 text-[10.5px] text-subtle">{timeAgo(n.createdAt)}</div>
              </div>
            ))
          ) : (
            <div className="px-4 py-6 text-center text-xs text-subtle">You&apos;re all caught up.</div>
          )}
        </div>
      </Dropdown>
    </div>
  );
}

function Profile() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const user = useAuth((s) => s.user);
  const router = useRouter();
  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pr-1.5 pl-1 transition-colors hover:bg-white/[0.05]">
        <Avatar name={user.name} src={OWNER_AVATAR} color="#8B5CF6" size={30} />
        <span className="hidden text-left leading-tight xl:block">
          <span className="block text-[12.5px] font-semibold">{user.name}</span>
          <span className="block text-[10.5px] text-subtle capitalize">{user.role.toLowerCase()}</span>
        </span>
        <ChevronDown className="size-3.5 text-subtle" />
      </button>
      <Dropdown open={open} className="right-0 w-56">
        <div className="border-b border-line px-4 py-3">
          <div className="text-[13px] font-semibold">{user.name}</div>
          <div className="truncate text-xs text-subtle">{user.email}</div>
        </div>
        <button
          className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-muted hover:bg-white/[0.05] hover:text-fg"
          onClick={async () => {
            await logout();
            router.replace("/login");
          }}
        >
          <LogOut className="size-4" /> Sign out
        </button>
      </Dropdown>
    </div>
  );
}

const sep = <span className="mx-1 h-6 w-px bg-line" aria-hidden />;

export function TopBar({ realtime, compact = false }: { realtime: RealtimeStatus; compact?: boolean }) {
  const { data: offices } = useOffices();
  const officeId = useUI((s) => s.officeId);
  const setOffice = useUI((s) => s.setOffice);
  const level = useUI((s) => s.activeFloorLevel);
  const setFloor = useUI((s) => s.setFloor);
  const camera = useUI((s) => s.camera);
  const cameraMode = useUI((s) => s.cameraMode);
  const setCameraMode = useUI((s) => s.setCameraMode);
  const night = useUI((s) => s.night);
  const lightMode = useUI((s) => s.lightMode);
  const setLightMode = useUI((s) => s.setLightMode);
  const addFloor = useAddFloor(officeId ?? undefined);
  const sidebarCollapsed = useUI((s) => s.sidebarCollapsed);
  const toggleSidebar = useUI((s) => s.toggleSidebar);
  const guest = useGuest();

  useEffect(() => {
    if (!officeId && offices?.[0]) setOffice(offices[0].id);
  }, [offices, officeId, setOffice]);

  const office = offices?.find((o) => o.id === officeId);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 rounded-[var(--radius-panel)] border border-line bg-card/80 px-3 backdrop-blur-xl">
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleSidebar}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle transition-colors hover:bg-white/[0.06] hover:text-fg max-md:hidden"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
        <label className="sr-only" htmlFor="office-select">Office</label>
        <div className="relative">
          <select
            id="office-select"
            value={officeId ?? ""}
            onChange={(e) => setOffice(e.target.value)}
            className="h-9 max-w-[11rem] appearance-none truncate rounded-lg bg-transparent pr-7 pl-2 text-[14px] font-semibold text-fg outline-none hover:bg-white/[0.04]"
          >
            {offices?.map((o) => (
              <option key={o.id} value={o.id} className="bg-card">
                {o.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2 text-subtle" />
        </div>
        {office?.location && (
          <span className="hidden items-center gap-1 text-xs text-subtle lg:flex">
            <MapPin className="size-3.5" /> {office.location}
          </span>
        )}
      </div>

      {!compact && sep}

      {!compact && <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Floors">
        {office?.floors.map((f) => (
          <Button key={f.id} size="sm" role="tab" aria-selected={f.level === level} active={f.level === level} onClick={() => setFloor(f.level)} className="min-w-9 shrink-0 font-semibold">
            {f.name}
          </Button>
        ))}
        {!guest && <Button size="icon-sm" variant="secondary" className="shrink-0" aria-label="Add floor" title="Add floor" disabled={!officeId || addFloor.isPending} onClick={() => addFloor.mutate()}>
          <Plus className="size-4" />
        </Button>}
      </div>}

      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {!compact && <>
        <Button variant="ghost" size="icon" title={cameraMode === "isometric" ? "Switch to free camera" : "Switch to isometric camera"} active={cameraMode === "free"} onClick={() => setCameraMode(cameraMode === "isometric" ? "free" : "isometric")}>
          {cameraMode === "isometric" ? <Box className="size-[17px]" /> : <Move3d className="size-[17px]" />}
        </Button>
        <Button variant="ghost" size="icon" className="max-xl:hidden" title="Rotate left" onClick={() => camera("rotate-left")}>
          <RotateCcw className="size-[17px]" />
        </Button>
        <Button variant="ghost" size="icon" className="max-xl:hidden" title="Rotate right" onClick={() => camera("rotate-right")}>
          <RotateCw className="size-[17px]" />
        </Button>
        <Button variant="ghost" size="icon" className="max-xl:hidden" title="Zoom in" onClick={() => camera("zoom-in")}>
          <ZoomIn className="size-[17px]" />
        </Button>
        <Button variant="ghost" size="icon" className="max-xl:hidden" title="Zoom out" onClick={() => camera("zoom-out")}>
          <ZoomOut className="size-[17px]" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title={lightMode === "auto" ? `Lighting follows the office clock (${night ? "night" : "day"}) — click to pin day` : lightMode === "day" ? "Pinned to day — click to pin night" : "Pinned to night — click to follow the clock"}
          onClick={() => setLightMode(lightMode === "auto" ? "day" : lightMode === "day" ? "night" : "auto")}
        >
          {lightMode === "auto" ? <SunMoon className="size-[17px]" /> : night ? <Moon className="size-[17px]" /> : <Sun className="size-[17px]" />}
        </Button>
        </>}
        {sep}
        <div className="hidden px-2 lg:block">
          <Clock />
        </div>
        {guest ? (
          <>
            <span className="hidden items-center gap-1.5 px-2 text-[11px] text-subtle lg:flex" title="Read-only public view, refreshed every 20 s">
              <StatusDot tone="primary" /> Guest view
            </span>
            <Link href="/login" className="ml-1 flex h-8 items-center rounded-lg bg-primary px-3 text-[12.5px] font-medium text-white">Sign in</Link>
          </>
        ) : (
          <>
            <span className="hidden items-center gap-1.5 px-2 text-[11px] text-subtle lg:flex" title="Real-time connection">
              <StatusDot tone={realtime === "live" ? "success" : realtime === "connecting" ? "warning" : "danger"} pulse={realtime === "live"} />
              {realtime === "live" ? "Live" : realtime === "connecting" ? "Connecting" : "Offline"}
            </span>
            <Notifications />
            <Profile />
          </>
        )}
      </div>
    </header>
  );
}
