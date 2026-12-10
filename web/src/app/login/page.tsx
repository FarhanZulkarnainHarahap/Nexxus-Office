"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "motion/react";
import { ArrowRight, Loader2 } from "lucide-react";
import { login } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/ui/brand";

const schema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});
type Values = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await login(v.email, v.password);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
    }
  });

  const field = "h-10 w-full rounded-lg border border-line bg-bg/70 px-3 text-sm outline-none transition-colors placeholder:text-subtle focus:border-accent/60";

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(80% 70% at 50% 30%, #2a2147 0%, #100d1c 70%)" }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-card/80 shadow-2xl backdrop-blur-xl"
      >
        <BrandLockup className="h-44 w-full" />
        <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
          <div>
            <h1 className="sr-only">Nexxus Office</h1>
            <p className="mt-1 text-xs text-muted">Sign in to your virtual AI office</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-muted">Email</label>
            <input id="email" type="email" autoComplete="email" className={field} {...register("email")} />
            {formState.errors.email && <p className="text-[11px] text-danger">{formState.errors.email.message}</p>}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-medium text-muted">Password</label>
              <Link href="/forgot-password" className="text-[11.5px] text-muted hover:text-fg">Forgot password?</Link>
            </div>
            <input id="password" type="password" autoComplete="current-password" className={field} {...register("password")} />
            {formState.errors.password && <p className="text-[11px] text-danger">{formState.errors.password.message}</p>}
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <>Sign in <ArrowRight className="size-4" /></>}
          </Button>
          <Link href="/" className="block text-center text-[12px] text-muted hover:text-fg">Just looking? View the office as a guest →</Link>
        </form>
      </motion.div>
    </div>
  );
}
