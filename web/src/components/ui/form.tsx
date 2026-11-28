"use client";

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

const field = "h-9 w-full rounded-lg border border-line bg-bg/60 px-3 text-[13px] text-fg outline-none transition-colors placeholder:text-subtle focus:border-accent/60 disabled:opacity-50";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(field, className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(field, "h-auto min-h-20 py-2", className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <select ref={ref} className={cn(field, "pr-7", className)} {...p}>
      {children}
    </select>
  );
});

export function Label({ children, hint, className }: { children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn("block space-y-1 text-[12px] font-medium text-muted", className)}>
      {children}
      {hint && <span className="block text-[11px] font-normal text-subtle">{hint}</span>}
    </label>
  );
}

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            onMouseDown={(e) => e.stopPropagation()}
            className={cn("max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line-strong bg-[#1b1630] shadow-2xl", wide ? "max-w-3xl" : "max-w-lg")}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h2 className="text-[15px] font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-subtle hover:bg-white/5 hover:text-fg">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between pt-3 text-[12px] text-muted">
      <span>
        {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}
      </span>
      <div className="flex gap-1">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-md border border-line px-2 py-1 disabled:opacity-30 hover:bg-white/5">Previous</button>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="rounded-md border border-line px-2 py-1 disabled:opacity-30 hover:bg-white/5">Next</button>
      </div>
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{error instanceof Error ? error.message : String(error)}</p>;
}

export function Card({ title, actions, children, className }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-card/70 p-4", className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-[13.5px] font-semibold">{title}</h3>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
