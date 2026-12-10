"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/env";
import { downloadFile, type FileItem } from "@/services/queries";
import { useAuth } from "@/stores/auth";

export type ChatArtifact = FileItem & { version?: number; validationStatus?: string; employeeId?: string | null };

export function ArtifactCard({ file }: { file: ChatArtifact }) {
  const [preview, setPreview] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const visual = file.mimeType.startsWith("image/") || file.mimeType === "application/pdf";
  const textLike = file.mimeType.startsWith("text/") || file.mimeType === "application/json";

  useEffect(() => {
    if (!preview || !visual) return;
    let url: string | null = null;
    const controller = new AbortController();
    void fetch(`${API_URL}/files/${file.id}/content`, { headers: { Authorization: `Bearer ${useAuth.getState().accessToken}` }, credentials: "include", signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error("Preview unavailable"); return response.blob(); })
      .then(blob => { url = URL.createObjectURL(blob); setBlobUrl(url); })
      .catch(() => setBlobUrl(null));
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [file.id, preview, visual]);

  const show = async () => {
    setPreview(value => !value);
    if (!preview && textLike && text === null) {
      const result = await api<{ previewable: boolean; text?: string }>(`/files/${file.id}/preview`);
      setText(result.previewable ? result.text ?? "" : "Preview unavailable");
    }
  };

  const workspace = file.taskId ? `/tasks/${file.taskId}` : file.projectId ? `/projects/${file.projectId}` : "/files";
  return <article className="mt-2 rounded-lg border border-line bg-card/70 p-2" aria-label={`Artifact ${file.name}`}>
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{file.name}</p><p className="text-[10px] text-subtle">{file.mimeType} · {(file.sizeBytes / 1024).toFixed(1)} KB · v{file.version ?? 1} · {file.validationStatus ?? "UNVERIFIED"}</p></div>
      {(visual || textLike) && <Button type="button" size="icon-sm" variant="ghost" aria-label="Preview" onClick={() => void show()}><Eye className="size-3.5" /></Button>}
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Download" onClick={() => void downloadFile(file)}><Download className="size-3.5" /></Button>
      <Link href={workspace} aria-label="Open in workspace" className="flex size-7 items-center justify-center"><ExternalLink className="size-3.5" /></Link>
    </div>
    {preview && textLike && <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 text-[10px]">{text ?? "Loading…"}</pre>}
    {/* Blob URLs are authenticated ephemeral previews and cannot use Next's image optimizer. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {preview && blobUrl && file.mimeType.startsWith("image/") && <img src={blobUrl} alt={file.name} className="mt-2 max-h-64 rounded object-contain" />}
    {preview && blobUrl && file.mimeType === "application/pdf" && <iframe src={blobUrl} title={file.name} className="mt-2 h-72 w-full rounded border border-line" />}
  </article>;
}
