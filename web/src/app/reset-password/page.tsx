"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { AuthCard, authField } from "@/components/auth/auth-card";

const schema = z
  .object({
    password: z.string().min(10, "Use at least 10 characters").max(200),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
type Values = z.infer<typeof schema>;

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, password: v.password } });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  });

  if (!token)
    return (
      <div className="space-y-3 p-6">
        <h1 className="text-sm font-semibold">Reset link missing</h1>
        <p className="text-xs text-muted">Open the link from the reset email again, or request a new one.</p>
        <Link href="/forgot-password" className="block text-center text-[12px] text-muted hover:text-fg">Request a new link →</Link>
      </div>
    );
  if (done)
    return (
      <div className="space-y-4 p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
          <div>
            <h1 className="text-sm font-semibold">Password updated</h1>
            <p className="mt-1 text-xs text-muted">Every other session was signed out. Sign in with your new password.</p>
          </div>
        </div>
        <Link href="/login" className="flex h-9 items-center justify-center rounded-lg bg-primary text-[13px] font-medium text-white">Sign in</Link>
      </div>
    );
  return (
    <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
      <div>
        <h1 className="text-sm font-semibold">Choose a new password</h1>
        <p className="mt-1 text-xs text-muted">At least 10 characters. You&apos;ll be signed out everywhere else.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-xs font-medium text-muted">New password</label>
        <input id="password" type="password" autoComplete="new-password" className={authField} {...register("password")} />
        {formState.errors.password && <p className="text-[11px] text-danger">{formState.errors.password.message}</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="confirm" className="text-xs font-medium text-muted">Repeat new password</label>
        <input id="confirm" type="password" autoComplete="new-password" className={authField} {...register("confirm")} />
        {formState.errors.confirm && <p className="text-[11px] text-danger">{formState.errors.confirm.message}</p>}
      </div>
      {error && (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {error} <Link href="/forgot-password" className="underline">Request a new link</Link>
        </p>
      )}
      <Button type="submit" variant="primary" className="w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Loader2 className="size-4 animate-spin" /> : "Set new password"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthCard>
      <Suspense fallback={<div className="p-6 text-xs text-muted">Loading…</div>}>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
