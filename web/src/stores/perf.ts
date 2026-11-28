import { create } from "zustand";

export type PerfSample = { fps: number; frameMs: number; p95Ms: number; drawCalls: number; triangles: number; geometries: number; textures: number; characters?: number };

/** Measured renderer statistics (updated ~every 60 frames by PerfProbe). */
export const usePerf = create<{ sample: PerfSample | null; set: (s: PerfSample) => void }>((set) => ({
  sample: null,
  set: (sample) => set({ sample }),
}));

if (typeof window !== "undefined") {
  // Exposed for automated benchmarking (headless measurement scripts).
  usePerf.subscribe((s) => ((window as unknown as { __nexxusPerf?: PerfSample | null }).__nexxusPerf = { ...s.sample!, preset: (window as unknown as { __nexxusUI?: { getState: () => { graphics: string; lod: number } } }).__nexxusUI?.getState().graphics, lod: (window as unknown as { __nexxusUI?: { getState: () => { lod: number } } }).__nexxusUI?.getState().lod } as PerfSample));
}
