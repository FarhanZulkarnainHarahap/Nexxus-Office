"use client";

import { AuthGate } from "@/components/dashboard/auth-gate";
import { Sidebar } from "@/components/dashboard/sidebar";
import { TopBar } from "@/components/dashboard/top-bar";
import { useRealtime } from "@/hooks/useRealtime";

/** Shared chrome for management pages: sidebar + top bar + scrollable content. */
export function AppShell({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <AuthGate>
      <Inner title={title} subtitle={subtitle} actions={actions}>
        {children}
      </Inner>
    </AuthGate>
  );
}

function Inner({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const realtime = useRealtime();
  return (
    <div className="flex h-full gap-3 overflow-hidden bg-bg p-3">
      <div className="max-md:hidden">
        <Sidebar />
      </div>
      <main className="flex min-w-0 flex-1 flex-col gap-3">
        <TopBar realtime={realtime} compact />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[var(--radius-panel)] border border-line bg-card/40 p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight">{title}</h1>
              {subtitle && <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p>}
            </div>
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
