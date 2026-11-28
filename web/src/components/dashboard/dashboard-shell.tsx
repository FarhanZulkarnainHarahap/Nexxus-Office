"use client";

import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { DockPanels, DockRail } from "./dock";
import { OfficeViewport } from "@/components/office/office-viewport";
import { useRealtime } from "@/hooks/useRealtime";
import { useEffect } from "react";
import { useGuest } from "@/services/queries";
import { useUI } from "@/stores/ui";

/**
 * Main dashboard layout (desktop-first):
 *   sidebar | top bar
 *           | 3D viewport (fills the space) | open dock panels (0–2, stacked) | dock rail
 * Panels (employees, activity, projects, tasks, AI command, build mode) open from the rail.
 * Below xl the panels and rail move under the viewport; below md the page scrolls.
 */
export function DashboardShell() {
  const realtime = useRealtime();
  const guest = useGuest();
  const buildMode = useUI((s) => s.buildMode);
  // Guests can only look: never enter Build Mode (also blocks ?build=1 and shortcuts).
  useEffect(() => {
    if (guest && buildMode) useUI.getState().setBuildMode(false);
  }, [guest, buildMode]);
  return (
    <div className="flex h-full gap-3 overflow-hidden bg-bg p-3 max-md:overflow-y-auto">
      <div className="max-md:hidden">
        <Sidebar />
      </div>
      <main className="flex min-w-0 flex-1 flex-col gap-3">
        <TopBar realtime={realtime} />
        <div className="flex min-h-0 flex-1 gap-3 max-xl:flex-col">
          <OfficeViewport />
          <DockPanels />
          <DockRail />
        </div>
      </main>
    </div>
  );
}
