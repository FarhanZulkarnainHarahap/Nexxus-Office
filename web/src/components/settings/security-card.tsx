"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, ErrorNote, Input, Label } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import type { User } from "@/types/api";

/** Change password (signs out other devices) and change sign-in email; both need the current password. */
export function SecurityCard() {
  const user = useAuth((s) => s.user);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [mail, setMail] = useState({ current: "", email: "" });
  const [busy, setBusy] = useState<"pw" | "mail" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);

  const pwProblem = pw.next && pw.next.length < 10 ? "Use at least 10 characters" : pw.confirm && pw.next !== pw.confirm ? "Passwords don't match" : null;

  const changePassword = async () => {
    setErr(null);
    setMsg(null);
    setBusy("pw");
    try {
      const r = await api<{ accessToken: string; user: User }>("/auth/change-password", { method: "POST", body: { currentPassword: pw.current, newPassword: pw.next } });
      useAuth.getState().setSession(r.accessToken, r.user);
      setPw({ current: "", next: "", confirm: "" });
      setMsg("Password changed. Other devices were signed out.");
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(null);
    }
  };

  const changeEmail = async () => {
    setErr(null);
    setMsg(null);
    setBusy("mail");
    try {
      const r = await api<{ user: User }>("/auth/change-email", { method: "POST", body: { currentPassword: mail.current, email: mail.email } });
      const token = useAuth.getState().accessToken;
      if (token) useAuth.getState().setSession(token, r.user);
      setMail({ current: "", email: "" });
      setMsg(`Sign-in email changed to ${r.user.email}.`);
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Security">
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void changePassword();
          }}
        >
          <h3 className="text-[13px] font-semibold">Change password</h3>
          <Label>Current password<Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Label>
          <Label hint="At least 10 characters">New password<Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Label>
          <Label>Repeat new password<Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Label>
          {pwProblem && <p className="text-[11px] text-danger">{pwProblem}</p>}
          <Button size="sm" variant="primary" type="submit" disabled={busy !== null || !pw.current || !pw.next || pw.next !== pw.confirm || pw.next.length < 10}>
            {busy === "pw" ? <Loader2 className="size-4 animate-spin" /> : "Change password"}
          </Button>
        </form>
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void changeEmail();
          }}
        >
          <h3 className="text-[13px] font-semibold">Change sign-in email</h3>
          <p className="text-[12px] text-subtle">
            Currently <span className="text-fg">{user?.email}</span>. Password reset links are sent to this address, so use a mailbox you can read.
          </p>
          <Label>New email<Input type="email" autoComplete="email" value={mail.email} onChange={(e) => setMail({ ...mail, email: e.target.value })} /></Label>
          <Label>Current password<Input type="password" autoComplete="current-password" value={mail.current} onChange={(e) => setMail({ ...mail, current: e.target.value })} /></Label>
          <Button size="sm" type="submit" disabled={busy !== null || !mail.current || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.email)}>
            {busy === "mail" ? <Loader2 className="size-4 animate-spin" /> : "Change email"}
          </Button>
        </form>
      </div>
      {msg && <p className="mt-3 text-[12px] text-success">{msg}</p>}
      <ErrorNote error={err} />
    </Card>
  );
}
