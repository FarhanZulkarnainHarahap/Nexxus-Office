import { create } from "zustand";
import type { Vec2 } from "@/three/systems/navigation";

/**
 * CEO-directed character state (master prompts §10–22, RTS §16–26). These are *visual* directions
 * only: they move characters around the office and never pause, cancel or fake real AI task
 * execution, which runs server-side in BullMQ regardless of where a character stands.
 *
 * Visual priority (high → low): drag > CEO move/waypoints > furniture direction > hold position >
 * task / schedule behaviour (server) > idle.
 */
export type CharacterOverride =
  | { kind: "spot"; floorId: string; pos: Vec2; facing: number; label: string }
  | { kind: "object"; objectId: string; point: number; activity: string; label: string };

export type CharacterMenu = { employeeId: string; x: number; y: number };
export type Marker = { floorId: string; pos: Vec2; valid: boolean };

type State = {
  overrides: Record<string, CharacterOverride>;
  /** Queued destinations after the current override (Shift + click). */
  queues: Record<string, CharacterOverride[]>;
  /** Employees holding position (H): no autonomous re-targeting until released. */
  held: Record<string, true>;
  /** Multi-selection (Ctrl + click / Ctrl + drag box). The primary selection lives in useUI.selectedEmployeeId. */
  selection: string[];
  /** Move targeting active for the current selection (M). */
  moveMode: string | null;
  menu: CharacterMenu | null;
  /** Employee currently being dragged (camera controls are disabled meanwhile). */
  dragging: string | null;
  /** A character is pressed (possible pick-up): camera controls pause immediately. */
  pressing: boolean;
  marker: Marker | null;
  setOverride: (id: string, o: CharacterOverride | null) => void;
  /** Replace (or with append=true, queue) a destination. */
  command: (id: string, o: CharacterOverride, append?: boolean) => void;
  /** Character reached its current destination: advance the waypoint queue. */
  arrived: (id: string) => void;
  clearQueue: (id: string) => void;
  setHold: (id: string, on: boolean) => void;
  setSelection: (ids: string[]) => void;
  toggleSelection: (id: string) => void;
  setMoveMode: (id: string | null) => void;
  openMenu: (m: CharacterMenu | null) => void;
  setDragging: (id: string | null) => void;
  setMarker: (m: Marker | null) => void;
};

export const useCharacters = create<State>((set) => ({
  overrides: {},
  queues: {},
  held: {},
  selection: [],
  moveMode: null,
  menu: null,
  dragging: null,
  pressing: false,
  marker: null,
  setOverride: (id, o) =>
    set((s) => {
      const overrides = { ...s.overrides };
      if (o) overrides[id] = o;
      else delete overrides[id];
      const queues = { ...s.queues };
      if (!o) delete queues[id];
      return { overrides, queues };
    }),
  command: (id, o, append = false) =>
    set((s) => {
      if (append && s.overrides[id]) return { queues: { ...s.queues, [id]: [...(s.queues[id] ?? []), o] } };
      const queues = { ...s.queues };
      delete queues[id];
      return { overrides: { ...s.overrides, [id]: o }, queues };
    }),
  arrived: (id) =>
    set((s) => {
      const q = s.queues[id];
      if (!q?.length) return {};
      const [next, ...rest] = q;
      const queues = { ...s.queues };
      if (rest.length) queues[id] = rest;
      else delete queues[id];
      return { overrides: { ...s.overrides, [id]: next! }, queues };
    }),
  clearQueue: (id) =>
    set((s) => {
      const queues = { ...s.queues };
      delete queues[id];
      return { queues };
    }),
  setHold: (id, on) =>
    set((s) => {
      const held = { ...s.held };
      if (on) held[id] = true;
      else delete held[id];
      return { held };
    }),
  setSelection: (selection) => set({ selection }),
  toggleSelection: (id) => set((s) => ({ selection: s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id] })),
  setMoveMode: (moveMode) => set({ moveMode, menu: null }),
  openMenu: (menu) => set({ menu }),
  setDragging: (dragging) => set({ dragging }),
  setMarker: (marker) => set({ marker }),
}));

if (typeof window !== "undefined") {
  // Exposed for automated interaction tests (tools/screenshots); read/drive UI state only.
  (window as unknown as { __nexxusChars?: typeof useCharacters }).__nexxusChars = useCharacters;
}
