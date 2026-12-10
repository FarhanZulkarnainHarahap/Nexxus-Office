"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ErrorNote } from "@/components/ui/form";
import type { FormField, InteractionRequest } from "@/types/api";

function initial(request: InteractionRequest) {
  const defaults = Object.fromEntries(request.schema.fields.filter(field => field.defaultValue !== undefined).map(field => [field.id, field.defaultValue]));
  return { ...defaults, ...(request.draft ?? {}) };
}

export function DynamicInteractionForm({ request, onSubmitted }: { request: InteractionRequest; onSubmitted: () => Promise<void> }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => initial(request));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [catalog, setCatalog] = useState<ResourceCatalog | null>(null);
  useEffect(() => { void api<ResourceCatalog>("/ai/resource-catalog").then(setCatalog).catch(setError); }, []);
  const fields = useMemo(() => request.schema.fields.filter(field => !field.visibleWhen || values[field.visibleWhen.field] === field.visibleWhen.equals), [request.schema.fields, values]);
  const set = (id: string, value: unknown) => setValues(current => ({ ...current, [id]: value }));
  const send = async (action: "draft" | "submit") => {
    setBusy(true); setError(null);
    try {
      await api(`/tasks/${request.taskId}/interactions/${request.id}/${action}`, { method: action === "draft" ? "PUT" : "POST", body: { values, version: request.version } });
      await onSubmitted();
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  };
  return <form className="space-y-3" onSubmit={event => { event.preventDefault(); void send("submit"); }}>
    <div><h3 className="text-sm font-medium">{request.schema.title}</h3>{request.schema.description && <p className="text-xs text-muted">{request.schema.description}</p>}</div>
    {fields.map(field => <Field key={field.id} field={field} value={values[field.id]} catalog={catalog} onChange={value => set(field.id, value)} />)}
    <ErrorNote error={error} />
    <div className="flex flex-col gap-2 sm:flex-row"><Button type="submit" size="sm" variant="primary" disabled={busy}>Send & continue</Button><Button type="button" size="sm" disabled={busy} onClick={() => void send("draft")}>Save draft</Button><Button type="button" size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await api(`/tasks/${request.taskId}/interactions/${request.id}/cancel`, { method: "POST" }); await onSubmitted(); } catch (cause) { setError(cause); } finally { setBusy(false); } }}>Cancel request</Button></div>
  </form>;
}

type ResourceOption = { id: string; label: string; meta?: Record<string, unknown> };
type ResourceCatalog = { files: ResourceOption[]; workspaces: ResourceOption[]; integrations: ResourceOption[]; models: ResourceOption[] };

function Field({ field, value, catalog, onChange }: { field: FormField; value: unknown; catalog: ResourceCatalog | null; onChange: (value: unknown) => void }) {
  const common = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";
  const label = <label className="mb-1 block text-xs font-medium" htmlFor={field.id}>{field.label}{field.required ? " *" : ""}</label>;
  if (["checkbox", "toggle"].includes(field.kind)) return <div>{label}<input id={field.id} type="checkbox" checked={value === true} onChange={event => onChange(event.target.checked)} /></div>;
  if (["select", "radio"].includes(field.kind)) return <div>{label}<select id={field.id} className={common} value={typeof value === "string" ? value : ""} onChange={event => onChange(event.target.value)}><option value="">Choose…</option>{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
  if (field.kind === "multiselect") return <div>{label}<select id={field.id} multiple className={common} value={Array.isArray(value) ? value as string[] : []} onChange={event => onChange(Array.from(event.target.selectedOptions, option => option.value))}>{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
  const resource = ["image", "video", "audio", "file", "spreadsheet", "asset"].includes(field.kind) ? catalog?.files : field.kind === "workspace" ? catalog?.workspaces : field.kind === "integration" ? catalog?.integrations : field.kind === "model" ? catalog?.models : null;
  if (resource) return <div>{label}<select id={field.id} className={common} required={field.required} value={typeof value === "string" ? value : ""} onChange={event => onChange(event.target.value)}><option value="">Choose an authorized item…</option>{resource.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></div>;
  if (field.kind === "credential") return <div>{label}<p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">Credentials must be configured by an administrator in the server integration settings.</p></div>;
  if (["textarea", "table", "repeat"].includes(field.kind)) return <div>{label}<textarea id={field.id} className={common} rows={4} placeholder={field.placeholder} value={typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value)} onChange={event => { if (["table", "repeat"].includes(field.kind)) { try { onChange(JSON.parse(event.target.value)); } catch { onChange(event.target.value); } } else onChange(event.target.value); }} /></div>;
  const type = field.kind === "number" ? "number" : ["email", "url", "date", "time", "color"].includes(field.kind) ? field.kind : "text";
  return <div>{label}{field.description && <p className="mb-1 text-xs text-muted">{field.description}</p>}<input id={field.id} className={common} type={type} required={field.required} min={field.min} max={field.max} placeholder={field.placeholder} value={typeof value === "string" || typeof value === "number" ? value : ""} onChange={event => onChange(type === "number" ? event.target.valueAsNumber : event.target.value)} /></div>;
}
