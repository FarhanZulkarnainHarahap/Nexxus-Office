"use client";

import { motion } from "motion/react";
import { BrandLockup } from "@/components/ui/brand";

/** Shared frame of the signed-out pages (sign in, forgot password, reset password). */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(80% 70% at 50% 30%, #2a2147 0%, #100d1c 70%)" }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-card/80 shadow-2xl backdrop-blur-xl"
      >
        <BrandLockup className="h-44 w-full" />
        {children}
      </motion.div>
    </div>
  );
}

export const authField = "h-10 w-full rounded-lg border border-line bg-bg/70 px-3 text-sm outline-none transition-colors placeholder:text-subtle focus:border-accent/60";
