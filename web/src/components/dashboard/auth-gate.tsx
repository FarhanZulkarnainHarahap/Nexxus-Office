"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/stores/auth";
import { refreshSession } from "@/lib/api";

/**
 * Restores the session from the httpOnly refresh cookie; redirects to /login when there is none.
 * `allowGuest` (home page only): visitors without a session get the read-only public view instead.
 */
export function AuthGate({ children, allowGuest = false }: { children: React.ReactNode; allowGuest?: boolean }) {
  const status = useAuth((s) => s.status);
  const router = useRouter();

  useEffect(() => {
    if (status === "unknown") void refreshSession();
    if (status === "anonymous" && !allowGuest) router.replace("/login");
  }, [status, router, allowGuest]);

  if (status === "authenticated" || (status === "anonymous" && allowGuest)) return <>{children}</>;
  return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <span className="bg-gradient-to-r from-[#c4b5fd] to-primary bg-clip-text text-2xl font-extrabold tracking-[0.08em] text-transparent">NEXXUS</span>
          <div className="h-0.5 w-24 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/3 animate-[pulse-soft_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
          </div>
        </div>
      </div>
  );
}
