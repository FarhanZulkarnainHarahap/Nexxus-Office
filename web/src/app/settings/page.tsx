"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Label, Select } from "@/components/ui/form";
import { api, logout } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { useUI, type GraphicsPreset, type WallMode } from "@/stores/ui";
import { SecurityCard } from "@/components/settings/security-card";

export default function SettingsPage() {
  const user = useAuth((s) => s.user);
  const graphics = useUI((s) => s.graphics);
  const setGraphics = useUI((s) => s.setGraphics);
  const wallMode = useUI((s) => s.wallMode);
  const setWallMode = useUI((s) => s.setWallMode);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const router = useRouter();
  return (
    <AppShell title="Settings" subtitle="Personal preferences and account security.">
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Account">
          <dl className="grid grid-cols-2 gap-y-1 text-[13px]"><dt className="text-subtle">Name</dt><dd>{user?.name}</dd><dt className="text-subtle">Email</dt><dd>{user?.email}</dd><dt className="text-subtle">Role</dt><dd className="capitalize">{user?.role.toLowerCase()}</dd></dl>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={async () => { await logout(); router.replace("/login"); }}>Sign out</Button>
            <Button size="sm" onClick={async () => { setErr(null); try { const r = await api<{ revoked: number }>("/auth/logout-all", { method: "POST" }); setMsg(`Signed out ${r.revoked} session(s) on all devices.`); setTimeout(() => router.replace("/login"), 1200); } catch (e) { setErr(e); } }}>Sign out everywhere</Button>
          </div>
          {msg && <p className="mt-2 text-[12px] text-success">{msg}</p>}
          <ErrorNote error={err} />
        </Card>
        <div className="xl:col-span-2"><SecurityCard /></div>
        <Card title="3D office">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label hint="Low disables shadows, AO and downlights">Graphics preset<Select value={graphics} onChange={(e) => setGraphics(e.target.value as GraphicsPreset)}>{["low", "medium", "high", "ultra"].map((g) => <option key={g} value={g}>{g}</option>)}</Select></Label>
            <Label>Walls<Select value={wallMode} onChange={(e) => setWallMode(e.target.value as WallMode)}><option value="cutaway">Cutaway</option><option value="up">Walls up</option><option value="down">Walls down</option></Select></Label>
          </div>
          <p className="mt-2 text-[12px] text-subtle">Animations follow your operating system&apos;s reduced-motion preference.</p>
        </Card>
      </div>
    </AppShell>
  );
}
