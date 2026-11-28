"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Input, Label, Select, Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { taskStatusMeta, employeeStatusMeta } from "@/lib/status";
import { useEmployee, useEmployeeMemory, useEmployeeTasks, useModels } from "@/services/queries";
import { CLIP_IDS } from "@/three/characters/CharacterStage";

const CharacterStage = dynamic(() => import("@/three/characters/CharacterStage"), { ssr: false });

export default function EmployeeDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: e, isLoading } = useEmployee(id);
  const { data: tasks } = useEmployeeTasks(id);
  const { data: memory } = useEmployeeMemory(id);
  const { data: models } = useModels();
  const qc = useQueryClient();
  const [clip, setClip] = useState("idle");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  if (isLoading || !e) return <AppShell title="Employee">{isLoading ? <Skeleton className="h-60" /> : <Empty>Not found.</Empty>}</AppShell>;
  const val = (k: string, d: string) => edit[k] ?? d;
  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await api(`/employees/${e.id}`, { method: "PATCH", body: { ...edit, model: edit.model === "" ? undefined : edit.model } });
      setEdit({});
      await qc.invalidateQueries({ queryKey: ["employee", id] });
      await qc.invalidateQueries({ queryKey: ["employees"] });
    } catch (x) {
      setErr(x);
    } finally {
      setSaving(false);
    }
  };
  const st = e.state?.status ?? "OFFLINE";
  const allModels = (models ?? []).flatMap((m) => m.models);
  return (
    <AppShell title={e.name} subtitle={e.role.title} actions={<Link href="/employees" className="text-[12px] text-muted hover:text-fg">← All employees</Link>}>
      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <div className="space-y-3">
          <div className="h-[460px] overflow-hidden rounded-xl border border-line bg-gradient-to-b from-[#2a2147] to-[#151225]" aria-label="Character preview">
            <CharacterStage roles={[e.role.key]} models={[e.modelUrl]} clip={clip} camera={[0.5, 1.2, 3.0]} target={[0, 0.8, 0]} />
          </div>
          <Label>
            Animation preview
            <Select value={clip} onChange={(x) => setClip(x.target.value)}>
              {CLIP_IDS.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
            </Select>
          </Label>
          <p className="text-[11px] leading-relaxed text-subtle">Shared VRoid base model (pixiv VRM sample) with this role&apos;s palette. Export a dedicated VRoid model to replace it — see docs/CHARACTER_ASSET_REPORT.md.</p>
        </div>
        <div className="space-y-4">
          <Card title="Status">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <Avatar name={e.name} src={e.avatarUrl} color={e.accentColor} size={36} />
              <Badge tone={employeeStatusMeta[st].tone === "primary" ? "primary" : "muted"}>{employeeStatusMeta[st].label}</Badge>
              <span className="text-muted">{e.currentTask ? `Task: ${e.currentTask.title}` : (e.state?.activityLabel ?? "Idle")}</span>
              {e.state?.simulated && <Badge>simulated daily life</Badge>}
            </div>
          </Card>
          <Card title="Profile & AI configuration" actions={<Button size="sm" variant="primary" disabled={!Object.keys(edit).length || saving} onClick={save}>{saving ? "Saving…" : "Save"}</Button>}>
            <div className="grid gap-3 md:grid-cols-2">
              <Label>Name<Input value={val("name", e.name)} onChange={(x) => setEdit({ ...edit, name: x.target.value })} /></Label>
              <Label hint={allModels.length ? undefined : "No models discovered — configure the AI provider first."}>
                Model
                <Select value={val("model", e.model ?? "")} onChange={(x) => setEdit({ ...edit, model: x.target.value })}>
                  <option value="">Provider default</option>
                  {allModels.map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
              </Label>
              <Label className="md:col-span-2">Personality<Input value={val("personality", e.personality)} onChange={(x) => setEdit({ ...edit, personality: x.target.value })} /></Label>
              <Label className="md:col-span-2">Additional instructions<Textarea rows={3} value={val("instructions", e.instructions ?? "")} onChange={(x) => setEdit({ ...edit, instructions: x.target.value })} /></Label>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">{e.skills.map((s) => <Badge key={s.name}>{s.name}</Badge>)}</div>
            <div className="mt-2"><ErrorNote error={err} /></div>
          </Card>
          <Card title={`Tasks (${tasks?.length ?? 0})`}>
            {tasks?.length ? (
              <ul className="divide-y divide-line/60">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                    <Link href={`/tasks/${t.id}`} className="truncate hover:text-accent">{t.title}</Link>
                    <Badge tone={taskStatusMeta[t.status].tone}>{taskStatusMeta[t.status].label}</Badge>
                  </li>
                ))}
              </ul>
            ) : <Empty>No tasks yet.</Empty>}
          </Card>
          <Card title="Memory">
            {memory?.length ? memory.map((m) => <p key={m.id} className="border-b border-line/50 py-1.5 text-[12.5px]"><Badge>{m.kind}</Badge> {m.content} <span className="text-subtle">· {timeAgo(m.createdAt)}</span></p>) : <Empty>No stored memories yet.</Empty>}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
