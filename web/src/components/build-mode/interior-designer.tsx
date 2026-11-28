"use client";

/** AI Interior Designer: request → validated options → 3D preview → explicit approval → new layout version. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, ErrorNote, Label, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { api } from "@/lib/api";
import { useLayout } from "@/services/queries";
import { useUI } from "@/stores/ui";

type Opt = { title: string; summary: string; seats: number; objects: { assetId: string; x: number; y: number; z: number; rotationY: number }[]; validation: { ok: boolean; issues: string[] } };
type Proposal = { id: string; status: string; proposal: { planner: string; ai: string; options: Opt[] } };

export function InteriorDesigner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const officeId = useUI((s) => s.officeId) ?? undefined;
  const level = useUI((s) => s.activeFloorLevel);
  const setPreview = useUI((s) => s.setPreview);
  const { data: layout } = useLayout(officeId);
  const floor = layout?.floors.find((f) => f.level === level);
  const [roomId, setRoomId] = useState("");
  const [prompt, setPrompt] = useState("Redesign this room into a premium futuristic workspace with six desks, ergonomic chairs and purple ambient lighting.");
  const [p, setP] = useState<Proposal | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const room = roomId || floor?.rooms[0]?.id || "";
  const close = () => { setPreview(null); setActive(null); onClose(); };
  const call = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr(e); } finally { setBusy(false); } };

  return (
    <Dialog open={open} onClose={close} title="AI Interior Designer" wide>
      <div className="grid gap-3 md:grid-cols-[220px_1fr]">
        <Label>Room<Select value={room} onChange={(e) => setRoomId(e.target.value)}>{floor?.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.width}×{r.depth} m)</option>)}</Select></Label>
        <Label>Request<Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></Label>
      </div>
      <Button className="mt-2" size="sm" variant="primary" disabled={busy || !room} onClick={() => call(async () => { setP(await api<Proposal>("/interior-design/proposals", { method: "POST", body: { officeId, roomId: room, prompt } })); setActive(null); setPreview(null); })}>Generate proposals</Button>
      {p && (
        <div className="mt-3 space-y-2">
          <p className="text-[11.5px] text-subtle">Planner: {p.proposal.planner} · AI: {p.proposal.ai}. Nothing changes until you approve.</p>
          {p.proposal.options.map((o, i) => (
            <div key={i} className={`rounded-lg border p-2.5 text-[12.5px] ${active === i ? "border-accent bg-primary/10" : "border-line"}`}>
              <div className="flex items-center justify-between gap-2"><b>{o.title}</b><Badge tone={o.validation.ok ? "success" : "warning"}>{o.validation.ok ? "valid" : `${o.validation.issues.length} issue(s)`}</Badge></div>
              <p className="mt-0.5 text-muted">{o.summary} {o.seats} seats · {o.objects.length} objects.</p>
              {!o.validation.ok && <ul className="mt-1 list-disc pl-4 text-[11.5px] text-warning">{o.validation.issues.map((x) => <li key={x}>{x}</li>)}</ul>}
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" onClick={() => { setActive(i); setPreview(o.objects); }}>Preview in 3D</Button>
                <Button size="sm" variant="primary" disabled={busy || p.status !== "PENDING"} onClick={() => call(async () => { await api(`/interior-design/proposals/${p.id}/approve`, { method: "POST", body: { optionIndex: i, force: !o.validation.ok } }); setP({ ...p, status: "APPROVED" }); setPreview(null); await qc.invalidateQueries(); })}>Approve & apply</Button>
              </div>
            </div>
          ))}
          <Button size="sm" disabled={busy || p.status !== "PENDING"} onClick={() => call(async () => { await api(`/interior-design/proposals/${p.id}/reject`, { method: "POST" }); setP({ ...p, status: "REJECTED" }); setPreview(null); })}>Reject all</Button>
          {p.status !== "PENDING" && <p className="text-[12px] text-success">Proposal {p.status.toLowerCase()}. Applied changes can be rolled back from Company → Layout history.</p>}
        </div>
      )}
      <div className="mt-2"><ErrorNote error={err} /></div>
      {active != null && <p className="mt-1 text-[11px] text-accent">Previewing “{p?.proposal.options[active]?.title}” as translucent furniture in the office — close this dialog to look around (preview stays until you approve, reject or reopen).</p>}
    </Dialog>
  );
}
