"use client";

import { Activity, Gauge, PanelTop, SquareDashedTopSolid } from "lucide-react";
import { useUI, type GraphicsPreset, type WallMode } from "@/stores/ui";
import { usePerf } from "@/stores/perf";
import { cn } from "@/lib/utils";

const PRESETS: GraphicsPreset[] = ["low", "medium", "high", "ultra"];
const WALLS: { id: WallMode; label: string }[] = [
  { id: "cutaway", label: "Cutaway" },
  { id: "up", label: "Walls up" },
  { id: "down", label: "Walls down" },
];

function Seg<T extends string>({ value, options, onChange, icon }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-line bg-sidebar/80 p-0.5 backdrop-blur-md">
      <span className="px-1 text-subtle">{icon}</span>
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={cn("rounded-md px-1.5 py-0.5 text-[10.5px] font-medium capitalize", value === o.id ? "bg-primary/70 text-white" : "text-muted hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ViewportControls() {
  const graphics = useUI((s) => s.graphics);
  const setGraphics = useUI((s) => s.setGraphics);
  const wallMode = useUI((s) => s.wallMode);
  const setWallMode = useUI((s) => s.setWallMode);
  const showStats = useUI((s) => s.showStats);
  const toggleStats = useUI((s) => s.toggleStats);
  const perf = usePerf((s) => s.sample);
  const ceilings = useUI((s) => s.ceilings);
  const toggleCeilings = useUI((s) => s.toggleCeilings);
  return (
    <>
      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
        <button className="rounded-lg border border-line bg-sidebar/80 px-2 py-1 text-xs text-fg" onClick={() => useUI.getState().camera("focus", [0, 0, 0], 5)}>City overview</button>
        <button className="rounded-lg border border-line bg-sidebar/80 px-2 py-1 text-xs text-fg" onClick={() => useUI.getState().camera("focus", [0, 0, 0], 30)}>Office view</button>
        <Seg value={graphics} options={PRESETS.map((p) => ({ id: p, label: p }))} onChange={setGraphics} icon={<Gauge className="size-3.5" />} />
        <Seg value={wallMode} options={WALLS} onChange={setWallMode} icon={<PanelTop className="size-3.5" />} />
        <button onClick={toggleCeilings} title={ceilings ? "Ceilings on (visible from inside rooms in free camera)" : "Ceilings off"} className={cn("flex size-7 items-center justify-center rounded-lg border border-line bg-sidebar/80 backdrop-blur-md", ceilings ? "text-accent" : "text-subtle hover:text-fg")}>
          <SquareDashedTopSolid className="size-3.5" />
        </button>
        <button onClick={toggleStats} title="Performance stats" className={cn("flex size-7 items-center justify-center rounded-lg border border-line bg-sidebar/80 backdrop-blur-md", showStats ? "text-accent" : "text-subtle hover:text-fg")}>
          <Activity className="size-3.5" />
        </button>
      </div>
      {showStats && perf && (
        <div className="pointer-events-none absolute top-12 left-3 rounded-lg border border-line bg-sidebar/85 px-2.5 py-1.5 font-mono text-[10.5px] leading-relaxed text-muted backdrop-blur-md">
          <div><span className="text-fg">{perf.fps}</span> fps · {perf.frameMs} ms (p95 {perf.p95Ms})</div>
          <div>{perf.drawCalls} draw calls · {(perf.triangles / 1000).toFixed(0)}k tris</div>
          <div>{perf.geometries} geometries · {perf.textures} textures</div>
        </div>
      )}
    </>
  );
}
