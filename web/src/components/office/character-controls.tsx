"use client";

/**
 * RTS character controls (master prompt v3 §19–25): hotkeys, selection rectangle and the group
 * command bar. Hotkeys are ignored while typing (inputs, textareas, editors, chat) and in Build Mode.
 *
 *   M move · right-click floor = direct move · Shift = append waypoint · S stop · H hold · Esc cancel
 *   Ctrl+click = toggle multi-select · Ctrl+drag on the floor = box select (plain drag keeps rotating the camera)
 */
import { useEffect } from "react";
import { Hand, Move, Square, X } from "lucide-react";
import { useCharacters } from "@/stores/characters";
import { useSelectionBox } from "@/stores/selection-box";
import { useUI } from "@/stores/ui";
import { useEmployees, useLayout } from "@/services/queries";
import { positions } from "@/three/characters/CharacterLayer";
import { stopAt } from "@/three/characters/commands";
import { Avatar } from "@/components/ui/misc";

const typingTarget = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest(".monaco-editor, .xterm, [role=textbox]")));
};

export function CharacterControls() {
  const selection = useCharacters((s) => s.selection);
  const held = useCharacters((s) => s.held);
  const moveMode = useCharacters((s) => s.moveMode);
  const primary = useUI((s) => s.selectedEmployeeId);
  const buildMode = useUI((s) => s.buildMode);
  const officeId = useUI((s) => s.officeId);
  const level = useUI((s) => s.activeFloorLevel);
  const selectEmployee = useUI((s) => s.selectEmployee);
  const { data: layout } = useLayout(officeId ?? undefined);
  const { data: employees } = useEmployees();
  const box = useSelectionBox((s) => s.box);
  const floorId = layout?.floors.find((f) => f.level === level)?.id;

  const ids = [...new Set([...(primary ? [primary] : []), ...selection])];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || typingTarget(e.target) || useUI.getState().buildMode) return;
      const st = useCharacters.getState();
      const prim = useUI.getState().selectedEmployeeId;
      const sel = [...new Set([...(prim ? [prim] : []), ...st.selection])];
      const key = e.key.toLowerCase();
      if (key === "escape") {
        if (st.moveMode) st.setMoveMode(null);
        else if (st.menu) st.openMenu(null);
        else if (sel.length) {
          st.setSelection([]);
          useUI.getState().selectEmployee(null);
        }
        return;
      }
      if (!sel.length || !floorId) return;
      if (key === "m") {
        e.preventDefault();
        st.setMoveMode(sel[0]!);
      } else if (key === "s") {
        e.preventDefault();
        stopAt(sel, floorId, (id) => positions.get(id));
      } else if (key === "h") {
        e.preventDefault();
        const allHeld = sel.every((id) => st.held[id]);
        for (const id of sel) st.setHold(id, !allHeld);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [floorId]);

  const group = ids.length > 1 ? ids.map((id) => employees?.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => Boolean(e)) : [];
  return (
    <>
      {box && (
        <div
          className="pointer-events-none fixed z-30 rounded-sm border border-[#22C55E] bg-[#22C55E]/10"
          style={{ left: Math.min(box.x0, box.x1), top: Math.min(box.y0, box.y1), width: Math.abs(box.x1 - box.x0), height: Math.abs(box.y1 - box.y0) }}
        />
      )}
      {moveMode && (
        <div className="pointer-events-auto absolute top-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#22C55E]/60 bg-card/90 px-3 py-1.5 text-[12px] shadow-lg backdrop-blur-xl">
          <Move className="size-3.5 text-[#22C55E]" /> Move command active — click a destination (Shift = add waypoint)
          <button className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] hover:bg-white/15" onClick={() => useCharacters.getState().setMoveMode(null)}>
            Esc
          </button>
        </div>
      )}
      {!buildMode && group.length > 1 && floorId && (
        <div className="pointer-events-auto absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-line bg-card/90 px-2.5 py-1.5 shadow-lg backdrop-blur-xl">
          <div className="flex -space-x-2">
            {group.slice(0, 6).map((e) => (
              <Avatar key={e.id} name={e.name} src={e.avatarUrl} color={e.accentColor} size={24} />
            ))}
          </div>
          <span className="text-[12px] text-muted">{group.length} selected</span>
          <button title="Move (M)" onClick={() => useCharacters.getState().setMoveMode(group[0]!.id)} className="flex items-center gap-1 rounded-lg bg-primary px-2 py-1 text-[11px] font-semibold text-white">
            <Move className="size-3" /> Move
          </button>
          <button title="Stop (S)" onClick={() => stopAt(group.map((e) => e.id), floorId, (id) => positions.get(id))} className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px]">
            <Square className="size-3" /> Stop
          </button>
          <button
            title="Hold position (H)"
            onClick={() => {
              const st = useCharacters.getState();
              const all = group.every((e) => held[e.id]);
              for (const e of group) st.setHold(e.id, !all);
            }}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px]"
          >
            <Hand className="size-3" /> {group.every((e) => held[e.id]) ? "Release" : "Hold"}
          </button>
          <button
            aria-label="Clear selection"
            onClick={() => {
              useCharacters.getState().setSelection([]);
              selectEmployee(null);
            }}
            className="grid size-6 place-items-center rounded text-subtle hover:text-fg"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
