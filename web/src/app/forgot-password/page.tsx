"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, MailCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { AuthCard, authField } from "@/components/auth/auth-card";

const schema = z.object({ email: z.email("Enter a valid email") });
type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email: v.email } });
      setSentTo(v.email);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  });

  return (
    <AuthCard>
      {sentTo ? (
        <div className="space-y-4 p-6">
          <div className="flex items-start gap-3">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
            <div>
              <h1 className="text-sm font-semibold">Check your inbox</h1>
              <p className="mt-1 text-xs text-muted">
                If an account exists for <span className="text-fg">{sentTo}</span>, we&apos;ve sent a link to choose a new password. It works once and expires soon. Check spam too.
              </p>
            </div>
          </div>
          <Link href="/login" className="block text-center text-[12px] text-muted hover:text-fg">← Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
          <div>
            <h1 className="text-sm font-semibold">Forgot your password?</h1>
            <p className="mt-1 text-xs text-muted">Enter your sign-in email and we&apos;ll email you a reset link.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-muted">Email</label>
            <input id="email" type="email" autoComplete="email" className={authField} {...register("email")} />
            {formState.errors.email && <p className="text-[11px] text-danger">{formState.errors.email.message}</p>}
          </div>
          {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? <Loader2 className="size-4 animate-spin" /> : "Send reset link"}
          </Button>
          <Link href="/login" className="block text-center text-[12px] text-muted hover:text-fg">← Back to sign in</Link>
        </form>
      )}
    </AuthCard>
  );
}
