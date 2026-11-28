import { create } from "zustand";

/** A reversible Build Mode operation. Both directions call the API, so the server stays the source of truth. */
export type BuildOp = { label: string; undo: () => Promise<void>; redo: () => Promise<void> };

type History = {
  past: BuildOp[];
  future: BuildOp[];
  busy: boolean;
  error: string | null;
  push: (op: BuildOp) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  clear: () => void;
};

const LIMIT = 100;

export const useBuildHistory = create<History>((set, get) => ({
  past: [],
  future: [],
  busy: false,
  error: null,
  push: (op) => set((s) => ({ past: [...s.past, op].slice(-LIMIT), future: [], error: null })),
  undo: async () => {
    const { past, busy } = get();
    const op = past.at(-1);
    if (!op || busy) return;
    set({ busy: true, error: null });
    try {
      await op.undo();
      set((s) => ({ past: s.past.slice(0, -1), future: [...s.future, op] }));
    } catch (e) {
      set({ error: `Undo failed: ${e instanceof Error ? e.message : e}` });
    } finally {
      set({ busy: false });
    }
  },
  redo: async () => {
    const { future, busy } = get();
    const op = future.at(-1);
    if (!op || busy) return;
    set({ busy: true, error: null });
    try {
      await op.redo();
      set((s) => ({ future: s.future.slice(0, -1), past: [...s.past, op] }));
    } catch (e) {
      set({ error: `Redo failed: ${e instanceof Error ? e.message : e}` });
    } finally {
      set({ busy: false });
    }
  },
  clear: () => set({ past: [], future: [], error: null }),
}));
