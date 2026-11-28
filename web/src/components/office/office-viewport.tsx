"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { Hammer, MousePointer2 } from "lucide-react";
import { useUI } from "@/stores/ui";
import { useLayout } from "@/services/queries";
import { cn } from "@/lib/utils";
import { ViewportControls } from "./viewport-controls";
import { BuildInspector } from "@/components/build-mode/build-inspector";
import { CharacterMenu } from "./character-menu";
import { CharacterControls } from "./character-controls";

// The WebGL scene is client-only and code-split so the dashboard shell renders immediately.
const OfficeScene = dynamic(() => import("@/three/scenes/OfficeScene"), {
  ssr: false,
  loading: () => <ViewportLoading />,
});

function ViewportLoading() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
      <div className="size-10 animate-spin rounded-full border-2 border-primary/20 border-t-accent" />
      <span className="text-xs text-subtle">Loading 3D office…</span>
    </div>
  );
}

export function OfficeViewport() {
  const buildMode = useUI((s) => s.buildMode);
  const level = useUI((s) => s.activeFloorLevel);
  const officeId = useUI((s) => s.officeId);
  const { data: layout, isError } = useLayout(officeId ?? undefined);
  const floor = layout?.floors.find((f) => f.level === level);

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "relative min-h-[320px] min-w-0 flex-1 overflow-hidden rounded-[var(--radius-panel)] border border-dashed transition-colors",
        buildMode ? "border-primary/70" : "border-primary/35",
      )}
      style={{ background: "radial-gradient(120% 90% at 50% 40%, #2a2147 0%, #1a1530 55%, #120f20 100%)" }}
      aria-label="Interactive 3D office"
    >
      {/* subtle grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.25]"
        style={{ backgroundImage: "linear-gradient(rgb(167 139 250 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(167 139 250 / 0.07) 1px, transparent 1px)", backgroundSize: "40px 40px" }}
      />
      {/* One persistent WebGL context; floor changes animate inside the scene. */}
      <div className="absolute inset-0">
        <OfficeScene />
      </div>

      {isError && <div className="absolute inset-0 flex items-center justify-center text-sm text-danger">Couldn&apos;t load the office layout.</div>}

      {/* overlay: floor + mode */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
        <span className="rounded-lg border border-line bg-sidebar/80 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
          {floor ? `${floor.name} · ${floor.rooms.length} rooms · ${floor.objects.length} objects` : "—"}
        </span>
        <AnimatePresence>
          {buildMode && (
            <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold shadow-[var(--shadow-glow)]">
              <Hammer className="size-3" /> Build Mode
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <ViewportControls />
      <BuildInspector />
      <CharacterMenu />
      <CharacterControls />
      <div className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-lg border border-line bg-sidebar/70 px-2.5 py-1 text-[10.5px] text-subtle backdrop-blur-md">
        <MousePointer2 className="size-3" />
        {buildMode ? "Click select · R rotate · Del delete · Ctrl+Z undo" : "Drag rotate · Right-drag pan · Scroll zoom · F focus"}
      </div>
    </motion.section>
  );
}
