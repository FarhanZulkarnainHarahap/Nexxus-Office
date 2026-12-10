import { create } from "zustand";

/**
 * Real agent signals for character behaviour (from Socket.IO task events, never simulated):
 *   • `task:progress` → the agent is producing output right now (non-reactive map, read per frame),
 *   • `task:completed` / `task:failed` → a short-lived outcome badge on the character.
 */
const progress = new Map<string, number>();
export const STREAMING_WINDOW_MS = 8000;

export function markProgress(employeeId: string, now = Date.now()) {
  progress.set(employeeId, now);
}
export function isStreaming(employeeId: string, now = Date.now()) {
  const t = progress.get(employeeId);
  return t != null && now - t < STREAMING_WINDOW_MS;
}

export type Outcome = { kind: "done" | "failed"; at: number; detail?: string };
export const OUTCOME_MS = { done: 8000, failed: 90_000 } as const;

type State = {
  outcomes: Record<string, Outcome>;
  report: (employeeId: string, kind: Outcome["kind"], detail?: string) => void;
  clear: (employeeId: string) => void;
};

export const useAgentSignals = create<State>((set, get) => ({
  outcomes: {},
  report: (employeeId, kind, detail) => {
    const o: Outcome = { kind, at: Date.now(), detail };
    set((s) => ({ outcomes: { ...s.outcomes, [employeeId]: o } }));
    setTimeout(() => {
      if (get().outcomes[employeeId] === o) get().clear(employeeId);
    }, OUTCOME_MS[kind]);
  },
  clear: (employeeId) =>
    set((s) => {
      if (!s.outcomes[employeeId]) return s;
      const next = { ...s.outcomes };
      delete next[employeeId];
      return { outcomes: next };
    }),
}));
