"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Input, Label, Select } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useCompany, useEmployees, useModels, useProviders, useUsage } from "@/services/queries";

type TestResult = { status: "OK" | "FAILED" | "BLOCKED"; reason?: string; capabilities: null | { chat: { ok: boolean; latencyMs?: number; model?: string; error?: string }; streaming: boolean | null; jsonMode: boolean | null; toolCalling: boolean | null; usageReporting: boolean | null } };
const yn = (v: boolean | null | undefined) => (v == null ? "unknown" : v ? "yes" : "no");

export default function AISettings() {
  const { data: providers } = useProviders();
  const { data: models } = useModels();
  const { data: usage } = useUsage();
  const { data: employees } = useEmployees();
  const { data: company } = useCompany();
  const qc = useQueryClient();
  const [test, setTest] = useState<Record<string, TestResult>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<unknown>(null);
  const [ai, setAi] = useState<Record<string, number>>({});
  const runTest = async (id: string) => {
    setBusy(id);
    setErr(null);
    try { setTest({ ...test, [id]: await api<TestResult>(`/ai/providers/${id}/test`, { method: "POST", body: {} }) }); } catch (e) { setErr(e); } finally { setBusy(""); }
  };
  const allModels = (models ?? []).flatMap((m) => m.models);
  const aiCur = { maxDelegationDepth: 2, maxSubtasksPerPlan: 12, dailyTokenBudget: 0, ...(company?.settings.ai ?? {}), ...ai };
  return (
    <AppShell title="AI Settings" subtitle="Credentials stay on the API server (environment variables); this page only shows status.">
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Providers">
          {providers?.map((p) => {
            const r = test[p.id];
            return (
              <div key={p.id} className="space-y-2 border-b border-line/60 pb-3 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{p.name}</span>
                  <Badge tone={p.configured ? (p.health.ok ? "success" : "danger") : "warning"}>{p.configured ? (p.health.ok ? "reachable" : "unreachable") : "not configured"}</Badge>
                </div>
                <div className="text-[12px] text-muted">Default model: {p.defaultModel ?? "—"}{p.health.error ? ` · ${p.health.error}` : ""}</div>
                {!p.configured && <p className="rounded-lg bg-warning/10 px-3 py-2 text-[12px] text-warning">Live AI is BLOCKED: set AI_PROVIDER_BASE_URL, AI_PROVIDER_API_KEY and AI_DEFAULT_MODEL in api/.env (your 9router endpoint), then restart the API and worker.</p>}
                <Button size="sm" disabled={busy === p.id} onClick={() => runTest(p.id)}>{busy === p.id ? "Testing…" : "Test connection & capabilities"}</Button>
                {r && (
                  <div className="rounded-lg bg-bg/60 p-2 text-[12px]">
                    <div>Result: <b>{r.status}</b> {r.reason}</div>
                    {r.capabilities && <div className="text-muted">Chat: {r.capabilities.chat.ok ? `ok (${r.capabilities.chat.latencyMs} ms, ${r.capabilities.chat.model})` : r.capabilities.chat.error} · Streaming: {yn(r.capabilities.streaming)} · JSON mode: {yn(r.capabilities.jsonMode)} · Tool calling: {yn(r.capabilities.toolCalling)} · Usage reporting: {yn(r.capabilities.usageReporting)}</div>}
                  </div>
                )}
              </div>
            );
          })}
          <ErrorNote error={err} />
        </Card>
        <Card title="Discovered models">{allModels.length ? <div className="flex flex-wrap gap-1">{allModels.map((m) => <Badge key={m}>{m}</Badge>)}</div> : <Empty>No models discovered (provider not configured or unreachable).</Empty>}</Card>
        <Card title="Employee models">
          {employees?.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 py-1 text-[13px]">
              <span className="truncate">{e.name} <span className="text-subtle">· {e.role.title}</span></span>
              <Select className="max-w-[220px]" defaultValue="" onChange={async (x) => { await api(`/employees/${e.id}`, { method: "PATCH", body: { model: x.target.value || undefined } }); await qc.invalidateQueries({ queryKey: ["employees"] }); }} aria-label={`Model for ${e.name}`}>
                <option value="">Provider default</option>
                {allModels.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </div>
          ))}
        </Card>
        <Card title="Orchestration limits & budget" actions={<Button size="sm" variant="primary" disabled={!Object.keys(ai).length} onClick={async () => { await api("/company", { method: "PATCH", body: { settings: { ai: aiCur } } }); setAi({}); await qc.invalidateQueries({ queryKey: ["company"] }); }}>Save</Button>}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Label hint="0–5">Max delegation depth<Input type="number" min={0} max={5} value={aiCur.maxDelegationDepth} onChange={(e) => setAi({ ...ai, maxDelegationDepth: Number(e.target.value) })} /></Label>
            <Label hint="1–30">Max subtasks per plan<Input type="number" min={1} max={30} value={aiCur.maxSubtasksPerPlan} onChange={(e) => setAi({ ...ai, maxSubtasksPerPlan: Number(e.target.value) })} /></Label>
            <Label hint="0 = unlimited">Daily token budget<Input type="number" min={0} value={aiCur.dailyTokenBudget} onChange={(e) => setAi({ ...ai, dailyTokenBudget: Number(e.target.value) })} /></Label>
          </div>
        </Card>
        <Card title="Usage (last 30 days)" className="xl:col-span-2">
          {usage?.items.length ? (
            <table className="w-full text-[13px]"><thead className="text-[11px] text-subtle uppercase"><tr><th className="text-left">Model</th><th className="text-right">Runs</th><th className="text-right">Input tokens</th><th className="text-right">Output tokens</th></tr></thead><tbody>{usage.items.map((u, i) => <tr key={i} className="border-t border-line/60"><td>{u.model ?? "(failed before model call)"}</td><td className="text-right">{u.runs}</td><td className="text-right">{u.inputTokens.toLocaleString()}</td><td className="text-right">{u.outputTokens.toLocaleString()}</td></tr>)}</tbody></table>
          ) : <Empty>No AI executions recorded.</Empty>}
        </Card>
      </div>
    </AppShell>
  );
}
