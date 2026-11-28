"use client";

import { createContext, useContext } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Set by the dashboard dock: gives a docked panel its title icon and a close button. */
export const PanelDockContext = createContext<{ icon: LucideIcon; onClose: () => void } | null>(null);

type PanelProps = Omit<HTMLMotionProps<"section">, "title"> & { title?: React.ReactNode; actions?: React.ReactNode; bodyClassName?: string; delay?: number };

/** Glass card used for every dashboard panel. */
export function Panel({ title, actions, className, bodyClassName, children, delay = 0, ...rest }: PanelProps) {
  const dock = useContext(PanelDockContext);
  const Icon = dock?.icon;
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay }}
      className={cn(
        "relative flex min-h-0 flex-col overflow-hidden rounded-[var(--radius-panel)] border border-line bg-card/80 shadow-[var(--shadow-panel)] backdrop-blur-xl",
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:bg-gradient-to-b before:from-white/[0.035] before:to-transparent",
        className,
      )}
      {...rest}
    >
      {(title || actions || dock) && (
        <header className="relative flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
          <h2 className="flex min-w-0 items-center gap-2 truncate text-[14px] font-semibold tracking-[-0.01em] text-fg">
            {Icon && <Icon className="size-4 shrink-0 text-accent" aria-hidden />}
            <span className="truncate">{title}</span>
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            {actions}
            {dock && (
              <button
                type="button"
                onClick={dock.onClose}
                aria-label={`Close ${typeof title === "string" ? title : "panel"}`}
                title="Close"
                className="ml-1 grid size-7 place-items-center rounded-md text-subtle transition-colors hover:bg-white/[0.06] hover:text-fg"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </header>
      )}
      <div className={cn("relative min-h-0 flex-1", bodyClassName)}>{children as React.ReactNode}</div>
    </motion.section>
  );
}
