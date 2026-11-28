import { create } from "zustand";

/** Screen-space selection rectangle while Ctrl + dragging on the floor (drawn by the DOM overlay). */
export type SelectionBox = { x0: number; y0: number; x1: number; y1: number };

export const useSelectionBox = create<{ box: SelectionBox | null; set: (b: SelectionBox | null) => void }>((set) => ({
  box: null,
  set: (box) => set({ box }),
}));
