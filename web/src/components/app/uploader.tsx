"use client";

import { useRef, useState } from "react";
import { RotateCcw, Upload, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { uploadFilesCancelable, type FileItem } from "@/services/queries";
import { Progress } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** Drag-and-drop / click uploader with real upload progress. Server validates type, size and content. */
export function Uploader({ extra = {}, onDone, onFiles, compact }: { extra?: Record<string, string>; onDone?: (ids: string[]) => void; onFiles?: (files: FileItem[]) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const qc = useQueryClient();
  const active = useRef<ReturnType<typeof uploadFilesCancelable> | null>(null);
  const [retryFiles, setRetryFiles] = useState<File[]>([]);
  const send = async (files: File[]) => {
    if (!files.length) return;
    setErr(null);
    setPct(0);
    setRetryFiles(files);
    try {
      active.current = uploadFilesCancelable(files, extra, setPct);
      const r = await active.current.promise;
      await qc.invalidateQueries({ queryKey: ["files"] });
      onDone?.(r.items.map((i) => i.id));
      onFiles?.(r.items);
      setRetryFiles([]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      active.current = null;
      setPct(null);
    }
  };
  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void send([...e.dataTransfer.files]);
        }}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (files.length) { e.preventDefault(); void send(files); }
        }}
        className={cn("flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-[12px] text-muted transition-colors", compact ? "py-3" : "py-6", over ? "border-accent bg-primary/10" : "border-line-strong hover:border-accent/60")}
      >
        <Upload className="size-4" />
        Drop, paste, or click to upload <span className="text-subtle">(documents, spreadsheets, images, source, zip, 3D · max 25 MB)</span>
      </button>
      <input ref={input} type="file" multiple hidden onChange={(e) => void send([...(e.target.files ?? [])])} />
      {pct != null && <div className="mt-2 flex items-center gap-2"><Progress value={pct} className="flex-1" /><button type="button" onClick={() => active.current?.cancel()} aria-label="Cancel upload"><X className="size-4" /></button></div>}
      {err && <div className="mt-2 flex items-center gap-2 text-[12px] text-danger"><span>{err}</span>{retryFiles.length > 0 && <button type="button" className="inline-flex items-center gap-1" onClick={() => void send(retryFiles)}><RotateCcw className="size-3" />Retry</button>}</div>}
    </div>
  );
}
