"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Dialog, ErrorNote, Input, Pager, Select } from "@/components/ui/form";
import { Uploader } from "@/components/app/uploader";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { downloadFile, useFiles } from "@/services/queries";

export default function FilesPage() {
  const [f, setF] = useState({ q: "", kind: "", page: 1 });
  const { data, isLoading, error } = useFiles(f);
  const qc = useQueryClient();
  const [preview, setPreview] = useState<{ name: string; text: string } | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const run = async (fn: () => Promise<unknown>) => { setErr(null); try { await fn(); } catch (e) { setErr(e); } };
  return (
    <AppShell title="Files" subtitle="Uploads and AI-generated deliverables. Downloads are authorized per company; storage paths are never exposed.">
      <Uploader />
      <div className="my-3 flex flex-wrap gap-2">
        <Input placeholder="Search file name" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} className="max-w-xs" aria-label="Search files" />
        <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, page: 1 })} className="max-w-[180px]" aria-label="Kind"><option value="">All files</option><option value="upload">Uploads</option><option value="deliverable">Deliverables</option></Select>
      </div>
      <ErrorNote error={error ?? err} />
      {isLoading && <Skeleton className="h-40" />}
      {data && !data.items.length && <Empty>No files yet.</Empty>}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-white/[0.03] text-[11px] tracking-wide text-subtle uppercase"><tr><th className="px-3 py-2">Name</th><th className="px-3 py-2">Kind</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Task</th><th className="px-3 py-2">Added</th><th className="px-3 py-2" /></tr></thead>
            <tbody>
              {data.items.map((x) => (
                <tr key={x.id} className="border-t border-line/60">
                  <td className="max-w-[320px] truncate px-3 py-2">{x.name}</td>
                  <td className="px-3 py-2"><Badge tone={x.kind === "deliverable" ? "success" : "muted"}>{x.kind}</Badge></td>
                  <td className="px-3 py-2 text-muted">{(x.sizeBytes / 1024).toFixed(1)} KB</td>
                  <td className="max-w-[220px] truncate px-3 py-2">{x.task ? <Link className="hover:text-accent" href={`/tasks/${x.task.id}`}>{x.task.title}</Link> : "—"}</td>
                  <td className="px-3 py-2 text-subtle">{timeAgo(x.createdAt)}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-0.5">
                      {/^(text\/|application\/json)/.test(x.mimeType) && <Button size="icon-sm" variant="ghost" aria-label="Preview" onClick={() => run(async () => { const r = await api<{ previewable: boolean; text?: string }>(`/files/${x.id}/preview`); setPreview({ name: x.name, text: r.text ?? "Preview not available" }); })}><Eye className="size-3.5" /></Button>}
                      <Button size="icon-sm" variant="ghost" aria-label="Download" onClick={() => run(() => downloadFile(x))}><Download className="size-3.5" /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Delete" onClick={() => run(async () => { if (confirm(`Delete ${x.name}?`)) { await api(`/files/${x.id}`, { method: "DELETE" }); await qc.invalidateQueries({ queryKey: ["files"] }); } })}><Trash2 className="size-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setF({ ...f, page })} />}
      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name ?? ""} wide>
        <pre className="max-h-[60vh] overflow-auto rounded-lg bg-bg p-3 text-[12px] whitespace-pre-wrap text-muted">{preview?.text}</pre>
      </Dialog>
    </AppShell>
  );
}
