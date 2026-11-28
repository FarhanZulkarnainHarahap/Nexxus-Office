"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export function Progress({ value, className, tone = "primary" }: { value: number; className?: string; tone?: "primary" | "success" | "warning" }) {
  const color = tone === "success" ? "bg-success" : tone === "warning" ? "bg-warning" : "bg-gradient-to-r from-primary to-accent";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse-soft rounded-md bg-white/[0.06]", className)} />;
}

/** Owner (CEO) portrait — the CEO is the signed-in user, not an AI employee. */
export const OWNER_AVATAR = "/avatars/ceo.webp";
const SILHOUETTE = "/avatars/silhouette.svg";

/**
 * Employee portrait rendered from the actual 3D character (web/public/avatars). Falls back to a
 * neutral silhouette — never initials — when no portrait exists or it fails to load.
 */
export function Avatar({ name, src, color, size = 28, ring }: { name: string; src?: string | null; color?: string; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const url = !src || broken ? SILHOUETTE : src;
  return (
    <span
      className={cn("relative inline-flex shrink-0 overflow-hidden rounded-full bg-elevated", ring && "ring-2 ring-accent/70 ring-offset-2 ring-offset-card")}
      style={{ width: size, height: size, boxShadow: color ? `inset 0 0 0 1.5px ${color}66` : undefined }}
      title={name}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- small static portraits; next/image adds no value here */}
      <img src={url} alt={name} width={size} height={size} loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} className="size-full object-cover" />
    </span>
  );
}

export function StatusDot({ tone, pulse }: { tone: "success" | "warning" | "danger" | "muted" | "primary"; pulse?: boolean }) {
  const c = { success: "bg-success", warning: "bg-warning", danger: "bg-danger", muted: "bg-subtle", primary: "bg-accent" }[tone];
  return (
    <span className="relative inline-flex size-2">
      {pulse && <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", c)} />}
      <span className={cn("relative inline-flex size-2 rounded-full", c)} />
    </span>
  );
}

export function Badge({ children, tone = "muted", className }: { children: React.ReactNode; tone?: "muted" | "primary" | "success" | "warning" | "danger"; className?: string }) {
  const t = {
    muted: "bg-white/[0.06] text-muted",
    primary: "bg-primary/15 text-accent",
    success: "bg-success/15 text-success",
    warning: "bg-warning/15 text-warning",
    danger: "bg-danger/15 text-danger",
  }[tone];
  return <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", t, className)}>{children}</span>;
}

export function Empty({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex h-full items-center justify-center px-4 py-3 text-center text-xs leading-relaxed text-subtle", className)}>{children}</div>;
}
