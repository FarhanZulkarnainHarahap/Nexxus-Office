"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline";
type Size = "sm" | "md" | "icon" | "icon-sm";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white shadow-[0_6px_20px_-8px_rgb(139_92_246/0.8)] hover:bg-[#9a70f8]",
  secondary: "bg-surface text-fg hover:bg-surface-hover",
  ghost: "text-muted hover:bg-white/[0.06] hover:text-fg",
  outline: "border border-line-strong text-fg hover:border-accent/60 hover:bg-primary/10",
};
const sizes: Record<Size, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
  icon: "size-9",
  "icon-sm": "size-7",
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; active?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant = "secondary", size = "md", active, ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex select-none items-center justify-center rounded-lg font-medium transition-[background,color,box-shadow,transform] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-45",
        variants[variant],
        sizes[size],
        active && "bg-primary text-white shadow-[var(--shadow-glow)] hover:bg-primary",
        className,
      )}
      {...props}
    />
  );
});
