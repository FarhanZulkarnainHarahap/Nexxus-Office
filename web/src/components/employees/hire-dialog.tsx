"use client";
/**
 * Hire a new AI employee: name, role, character model (live 3D preview), desk (auto / pick / none),
 * skills, personality, accent colour. Backed by POST /employees (+ GET /employees/roles, /employees/free-desks).
 */
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { qk } from "@/services/queries";
import { Button } from "@/components/ui/button";
import { Dialog, ErrorNote, Input, Label, Select, Textarea } from "@/components/ui/form";
import type { Employee } from "@/types/api";

const CharacterStage = dynamic(() => import("@/three/characters/CharacterStage"), { ssr: false });

type Role = { id: string; key: string; title: string; description: string | null };
type Desk = { id: string; x: number; z: number; floor: { level: number } };
type Manifest = { models?: Record<string, { url: string; gender?: string; summary?: string }>; roles?: Record<string, { model?: string; modelId?: string }> };

const ACCENTS = ["#8B5CF6", "#2F5D8A", "#3F6E4E", "#C94F45", "#C9A45C", "#E58A4E", "#2A7F8F", "#7B5EA7"];

export function HireButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
        <UserPlus className="size-4" /> Add employee
      </Button>
      <HireDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function HireDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ["employee-roles"], enabled: open, queryFn: () => api<{ items: Role[] }>("/employees/roles").then((r) => r.items) });
  const desks = useQuery({ queryKey: ["free-desks"], enabled: open, queryFn: () => api<{ items: Desk[] }>("/employees/free-desks").then((r) => r.items) });
  const manifest = useQuery({ queryKey: ["character-manifest"], enabled: open, staleTime: Infinity, queryFn: () => fetch("/models/characters/characters.json").then((r) => r.json() as Promise<Manifest>) });
  const models = useMemo(() => Object.entries(manifest.data?.models ?? {}).filter(([id]) => id !== "ceo"), [manifest.data]);

  const [name, setName] = useState("");
  const [pickedRole, setRoleId] = useState("");
  const [pickedModel, setModelUrl] = useState("");
  const [desk, setDesk] = useState("auto");
  const [skills, setSkills] = useState("");
  const [personality, setPersonality] = useState("");
  const [accent, setAccent] = useState(ACCENTS[0]!);
  // Defaults: first role; that role's default character (until the owner picks one).
  const roleId = pickedRole || roles.data?.[0]?.id || "";
  const role = roles.data?.find((r) => r.id === roleId);
  const modelUrl = pickedModel || (role ? manifest.data?.roles?.[role.key]?.model : undefined) || models[0]?.[1].url || "";

  const reset = () => { setName(""); setSkills(""); setPersonality(""); setDesk("auto"); setModelUrl(""); };
  const hire = useMutation({
    mutationFn: () => api<Employee>("/employees", {
      method: "POST",
      body: {
        name: name.trim(), roleId, accentColor: accent, personality: personality.trim(),
        skills: skills.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30),
        ...(modelUrl ? { modelUrl } : {}),
        ...(desk === "none" ? {} : { workstation: desk }),
      },
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.employees });
      void qc.invalidateQueries({ queryKey: ["free-desks"] });
      void qc.invalidateQueries({ queryKey: ["public"] });
      reset();
      onClose();
    },
  });

  const valid = name.trim().length > 0 && Boolean(roleId);
  return (
    <Dialog open={open} onClose={onClose} title="Add employee" wide>
      <form
        className="grid gap-4 md:grid-cols-[1fr_220px]"
        onSubmit={(e) => { e.preventDefault(); if (valid && !hire.isPending) hire.mutate(); }}
      >
        <div className="space-y-3">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Aisyah Putri" autoFocus aria-label="Employee name" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Role</Label>
              <Select value={roleId} onChange={(e) => { setRoleId(e.target.value); setModelUrl(""); }} aria-label="Role">
                {(roles.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </Select>
            </div>
            <div>
              <Label hint="Shown in the office">Character</Label>
              <Select value={modelUrl} onChange={(e) => setModelUrl(e.target.value)} aria-label="Character model">
                {models.map(([id, m]) => <option key={id} value={m.url}>{id.replace(/-/g, " ")}{m.gender ? ` · ${m.gender}` : ""}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label hint={desks.data ? `${desks.data.length} free` : undefined}>Desk</Label>
            <Select value={desk} onChange={(e) => setDesk(e.target.value)} aria-label="Desk">
              <option value="auto">First free desk</option>
              <option value="none">No desk yet</option>
              {(desks.data ?? []).map((d) => <option key={d.id} value={d.id}>L{d.floor.level} · desk at ({d.x.toFixed(1)}, {d.z.toFixed(1)})</option>)}
            </Select>
          </div>
          <div>
            <Label hint="comma separated">Skills</Label>
            <Input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="TypeScript, Research, Copywriting" aria-label="Skills" />
          </div>
          <div>
            <Label>Personality</Label>
            <Textarea value={personality} onChange={(e) => setPersonality(e.target.value)} rows={3} maxLength={2000} placeholder="Calm, detail-oriented, explains decisions clearly." aria-label="Personality" />
          </div>
          <div>
            <Label>Accent colour</Label>
            <div className="flex gap-2" role="radiogroup" aria-label="Accent colour">
              {ACCENTS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={accent === c} aria-label={c} onClick={() => setAccent(c)} className="size-6 rounded-full border-2 transition-transform hover:scale-110" style={{ background: c, borderColor: accent === c ? "#fff" : "transparent" }} />
              ))}
            </div>
          </div>
          {(roles.error || hire.error) && <ErrorNote error={roles.error ?? hire.error} />}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!valid || hire.isPending}>{hire.isPending ? "Hiring…" : "Hire"}</Button>
          </div>
        </div>
        <div className="h-[300px] overflow-hidden rounded-xl border border-line bg-gradient-to-b from-[#2a2147] to-[#151225] md:h-auto" aria-label="Character preview">
          {open && role && modelUrl && <CharacterStage roles={[role.key]} models={[modelUrl]} clip="idle" camera={[0, 1.0, 3.4]} target={[0, 0.85, 0]} />}
        </div>
      </form>
    </Dialog>
  );
}
