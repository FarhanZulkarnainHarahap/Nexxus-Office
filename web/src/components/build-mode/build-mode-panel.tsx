"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Redo2, Undo2 } from "lucide-react";
import { useBuildHistory } from "@/stores/build-history";
import { InteriorDesigner } from "./interior-designer";
import { Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  Archive, Armchair, Coffee, Gamepad2, Grid3x3, LampFloor, LibraryBig, Monitor, Presentation, RectangleHorizontal, Search, Server, Sofa, Sprout, Table, type LucideIcon,
} from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/misc";
import { useFurniture } from "@/services/queries";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";

const assetIcon: Record<string, LucideIcon> = {
  "desk-standard": Table,
  "desk-executive": Table,
  "desk-reception": Table,
  "table-meeting": Table,
  "table-coffee": Table,
  "chair-office": Armchair,
  "computer-setup": Monitor,
  "server-rack": Server,
  "lamp-floor": LampFloor,
  "plant-floor": Sprout,
  "plant-small": Sprout,
  bookshelf: LibraryBig,
  "cabinet-low": Archive,
  "sofa-3seat": Sofa,
  whiteboard: Presentation,
  "rug-prayer": RectangleHorizontal,
  "counter-kitchen": Coffee,
  "coffee-machine": Coffee,
  "billiard-table": Gamepad2,
};

const AssetPreview = dynamic(() => import("./asset-preview"), { ssr: false });

export function BuildModePanel() {
  const buildMode = useUI((s) => s.buildMode);
  const setBuildMode = useUI((s) => s.setBuildMode);
  const category = useUI((s) => s.buildCategory);
  const setCategory = useUI((s) => s.setBuildCategory);
  const placing = useUI((s) => s.placingAssetId);
  const startPlacing = useUI((s) => s.startPlacing);
  const gridSnap = useUI((s) => s.gridSnap);
  const toggleGridSnap = useUI((s) => s.toggleGridSnap);
  const [q, setQ] = useState("");
  const [designer, setDesigner] = useState(false);
  const { data: all, isLoading } = useFurniture();
  const undo = useBuildHistory((s) => s.undo);
  const redo = useBuildHistory((s) => s.redo);
  const canUndo = useBuildHistory((s) => s.past.length > 0);
  const canRedo = useBuildHistory((s) => s.future.length > 0);
  const histErr = useBuildHistory((s) => s.error);
  // Legacy ids that alias a production asset are kept for saved layouts but hidden from the catalog.
  const data = useMemo(() => all?.filter((a) => !a.aliasOf), [all]);

  const categories = useMemo(() => ["all", ...new Set(data?.map((a) => a.category))], [data]);
  const items = data?.filter((a) => (category === "all" || a.category === category) && (a.name + " " + a.id + " " + a.category).toLowerCase().includes(q.toLowerCase()));
  const placingAsset = data?.find((a) => a.id === placing);

  return (
    <Panel
      delay={0.3}
      className={cn(buildMode && "border-primary/50 shadow-[var(--shadow-glow)]")}
      title="Build Mode"
      actions={
        <button
          role="switch"
          aria-checked={buildMode}
          aria-label="Toggle build mode"
          onClick={() => setBuildMode(!buildMode)}
          className={cn("relative h-5 w-9 rounded-full transition-colors", buildMode ? "bg-primary" : "bg-white/10")}
        >
          <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 35 }} className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow", buildMode ? "right-0.5" : "left-0.5")} />
        </button>
      }
      bodyClassName="flex flex-col gap-2 px-3 pb-3"
    >
      <div className="flex items-center gap-1.5">
        <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-line bg-bg/60 px-2">
          <Search className="size-3.5 shrink-0 text-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search furniture" className="min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-subtle" />
        </div>
        <button onClick={() => setDesigner(true)} title="AI Interior Designer" className="flex size-7 items-center justify-center rounded-lg border border-line text-accent hover:bg-primary/15">
          <Sparkles className="size-3.5" />
        </button>
        <button onClick={() => void undo()} disabled={!canUndo} title="Undo (Ctrl+Z)" className="flex size-7 items-center justify-center rounded-lg border border-line text-subtle hover:text-fg disabled:opacity-30">
          <Undo2 className="size-3.5" />
        </button>
        <button onClick={() => void redo()} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" className="flex size-7 items-center justify-center rounded-lg border border-line text-subtle hover:text-fg disabled:opacity-30">
          <Redo2 className="size-3.5" />
        </button>
        <button onClick={toggleGridSnap} title={gridSnap ? "Grid snapping on" : "Free placement"} className={cn("flex size-7 items-center justify-center rounded-lg border border-line", gridSnap ? "bg-primary/20 text-accent" : "text-subtle")}>
          <Grid3x3 className="size-3.5" />
        </button>
      </div>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={cn("shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-medium capitalize transition-colors", category === c ? "bg-primary/25 text-accent" : "text-subtle hover:text-fg")}
          >
            {c}
          </button>
        ))}
      </div>
      {placingAsset && (
        <div className="flex h-[92px] shrink-0 gap-2 rounded-lg border border-accent/40 bg-bg/60 p-1.5">
          <div className="w-[110px] shrink-0 overflow-hidden rounded-md bg-gradient-to-b from-surface to-card">
            <AssetPreview asset={placingAsset} />
          </div>
          <div className="min-w-0 text-[10.5px] leading-snug">
            <div className="truncate text-[12px] font-semibold">{placingAsset.name}</div>
            <div className="text-muted tabular-nums">{placingAsset.width.toFixed(2)} × {placingAsset.depth.toFixed(2)} × {placingAsset.height.toFixed(2)} m</div>
            <div className="text-subtle capitalize">{placingAsset.placement} · {placingAsset.triangles?.toLocaleString()} tris</div>
            <div className="truncate text-subtle" title={placingAsset.attribution ?? placingAsset.license}>{placingAsset.attribution ?? placingAsset.license}</div>
          </div>
        </div>
      )}
      {histErr && <p className="text-[10.5px] text-danger">{histErr}</p>}
      <div className="grid min-h-0 flex-1 auto-rows-[72px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 2xl:grid-cols-4">
        {isLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-full rounded-lg" />)}
        <AnimatePresence initial={false}>
          {items?.map((a) => {
            const Icon = assetIcon[a.id] ?? Grid3x3;
            const active = placing === a.id;
            return (
              <motion.button
                key={a.id}
                layout
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => startPlacing(active ? null : a.id)}
                title={`${a.name} — ${a.width.toFixed(2)}×${a.depth.toFixed(2)}×${a.height.toFixed(2)} m`}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg border bg-gradient-to-b from-surface to-card px-1 text-center transition-colors",
                  active ? "border-accent bg-primary/20 shadow-[var(--shadow-glow)]" : "border-line hover:border-accent/50",
                )}
              >
                {a.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.thumbnailUrl} alt="" loading="lazy" className="size-12 object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]" />
                ) : (
                  <Icon className={cn("size-5", active ? "text-white" : "text-accent")} strokeWidth={1.6} />
                )}
                <span className="line-clamp-1 text-[9.5px] leading-tight text-muted">{a.name}</span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
      <InteriorDesigner open={designer} onClose={() => setDesigner(false)} />
      {placing && <p className="text-[10.5px] leading-snug text-subtle">Click the floor to place · <kbd className="text-accent">R</kbd> rotate · <kbd className="text-accent">Esc</kbd> cancel</p>}
    </Panel>
  );
}
