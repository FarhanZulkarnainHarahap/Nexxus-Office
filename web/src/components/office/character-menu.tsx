"use client";

/**
 * Character context menu (master prompt §20). Opens on right-click (or the "⋯" action of the selected
 * character). Only actions that work for this character and office are shown; task actions use the
 * real backend (chat / task creation), and visual directions never touch real AI execution.
 */
import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Coffee, Focus, Hand, MessageSquare, MoonStar, MousePointerClick, RotateCcw, Sofa, User, Users, X } from "lucide-react";
import { useCharacters } from "@/stores/characters";
import { useUI } from "@/stores/ui";
import { useGuest, useEmployees, useFurniture, useLayout } from "@/services/queries";
import { findSpot, occupiedSpots, type SpotKind } from "@/three/characters/spots";
import { positions } from "@/three/characters/CharacterLayer";
import { Avatar } from "@/components/ui/misc";

export function CharacterMenu() {
  const guest = useGuest();
  const menu = useCharacters((s) => s.menu);
  const openMenu = useCharacters((s) => s.openMenu);
  const overrides = useCharacters((s) => s.overrides);
  const setOverride = useCharacters((s) => s.setOverride);
  const setMoveMode = useCharacters((s) => s.setMoveMode);
  const held = useCharacters((s) => s.held);
  const setHold = useCharacters((s) => s.setHold);
  const officeId = useUI((s) => s.officeId);
  const selectEmployee = useUI((s) => s.selectEmployee);
  const openDock = useUI((s) => s.openDock);
  const camera = useUI((s) => s.camera);
  const activeLevel = useUI((s) => s.activeFloorLevel);
  const { data: employees } = useEmployees();
  const { data: layout } = useLayout(officeId ?? undefined);
  const { data: catalog } = useFurniture();
  const assets = useMemo(() => new Map((catalog ?? []).map((a) => [a.id, a])), [catalog]);
  const router = useRouter();

  // Esc closes the menu or cancels a pending click-to-move
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      openMenu(null);
      setMoveMode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMenu, setMoveMode]);

  const e = menu && employees?.find((x) => x.id === menu.employeeId);
  if (!menu || !e || !layout) return null;

  const floorId = layout.floors.find((f) => f.level === activeLevel)?.id ?? null;
  const used = occupiedSpots(employees ?? [], overrides, e.id);
  const goto = (kind: SpotKind) => {
    const spot = findSpot(layout, assets, kind, e, used, floorId);
    return spot ? () => setOverride(e.id, { kind: "object", ...spot }) : null;
  };
  const close = () => openMenu(null);
  const pos = positions.get(e.id);

  const items: { icon: typeof User; label: string; run: (() => void) | null; hint?: string }[] = [
    { icon: MessageSquare, label: "Talk", run: () => (selectEmployee(e.id), openDock("ai")) },
    { icon: User, label: "View profile", run: () => router.push(`/employees/${e.id}`) },
    { icon: Briefcase, label: "Assign task", run: () => (selectEmployee(e.id), openDock("ai")), hint: "AI Command → Task" },
    { icon: MousePointerClick, label: "Move (M)", run: () => setMoveMode(e.id), hint: "click a destination; Shift adds waypoints" },
    { icon: Hand, label: held[e.id] ? "Release hold" : "Hold position (H)", run: () => setHold(e.id, !held[e.id]) },
    { icon: Briefcase, label: "Go to workstation", run: goto("workstation") },
    { icon: Users, label: "Go to meeting room", run: goto("meeting") },
    { icon: Coffee, label: "Go to coffee bar", run: goto("coffee") },
    { icon: Sofa, label: "Take a break", run: goto("break") },
    { icon: MoonStar, label: "Go to prayer room", run: goto("prayer") },
    ...(overrides[e.id] || held[e.id] ? [{ icon: RotateCcw, label: "Return to autonomous mode", run: () => (setOverride(e.id, null), setHold(e.id, false)) }] : []),
    { icon: Focus, label: "Focus camera", run: pos ? () => camera("focus", [pos[0], 0, pos[1]], 140) : null },
  ];

  // Public viewer: look only (focus camera); every action is locked behind sign-in.
  if (guest) for (const it of items) if (it.label !== "Focus camera") { it.run = null; it.hint = "Sign in to use"; }

  const x = Math.min(menu.x, window.innerWidth - 230), y = Math.min(menu.y, window.innerHeight - items.length * 32 - 70);
  return (
    <>
      <div className="fixed inset-0 z-40" onPointerDown={close} onContextMenu={(ev) => (ev.preventDefault(), close())} />
      <div role="menu" aria-label={`${e.name} actions`} className="fixed z-50 w-[220px] overflow-hidden rounded-xl border border-line bg-card/95 p-1 shadow-[var(--shadow-panel)] backdrop-blur-xl" style={{ left: x, top: y }}>
        <div className="flex items-center gap-2 px-2 pt-1.5 pb-2">
          <Avatar name={e.name} src={e.avatarUrl} color={e.accentColor} size={26} />
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold">{e.name}</div>
            <div className="truncate text-[10.5px] text-subtle">{e.role.title}</div>
          </div>
          <button className="ml-auto grid size-6 place-items-center rounded text-subtle hover:text-fg" aria-label="Close menu" onClick={close}>
            <X className="size-3.5" />
          </button>
        </div>
        {items.map(({ icon: Icon, label, run, hint }) => (
          <button
            key={label}
            role="menuitem"
            disabled={!run}
            title={run ? hint : guest ? "Sign in to use" : "Not available in this office"}
            onClick={() => {
              run?.();
              close();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-fg transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon className="size-3.5 text-accent" />
            {label}
          </button>
        ))}
        <p className="px-2 pt-1 pb-1.5 text-[10px] leading-snug text-subtle">Moving a character never pauses its real AI work.</p>
      </div>
    </>
  );
}
