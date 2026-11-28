"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { uploadFiles } from "@/services/queries";
import { Progress } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** Drag-and-drop / click uploader with real upload progress. Server validates type, size and content. */
export function Uploader({ extra = {}, onDone, compact }: { extra?: Record<string, string>; onDone?: (ids: string[]) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const qc = useQueryClient();
  const send = async (files: File[]) => {
    if (!files.length) return;
    setErr(null);
    setPct(0);
    try {
      const r = await uploadFiles(files, extra, setPct);
      await qc.invalidateQueries({ queryKey: ["files"] });
      onDone?.(r.items.map((i) => i.id));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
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
        className={cn("flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-[12px] text-muted transition-colors", compact ? "py-3" : "py-6", over ? "border-accent bg-primary/10" : "border-line-strong hover:border-accent/60")}
      >
        <Upload className="size-4" />
        Drop files or click to upload <span className="text-subtle">(xlsx, csv, pdf, docx, images, zip, glb, text · max 25 MB)</span>
      </button>
      <input ref={input} type="file" multiple hidden onChange={(e) => void send([...(e.target.files ?? [])])} />
      {pct != null && <Progress value={pct} className="mt-2" />}
      {err && <p className="mt-2 text-[12px] text-danger">{err}</p>}
    </div>
  );
}
