/**
 * Outgoing email over SMTP (nodemailer). Configured only through server-side env (SMTP_*, MAIL_FROM);
 * credentials never reach the web client.
 *
 * Without SMTP_HOST nothing is sent: in development the message is printed to the API log so the flow
 * can be tested locally; in production only a warning without the message body is logged (a reset link
 * in a log file would be a credential).
 */
import nodemailer, { type Transporter } from "nodemailer";
import { env, isProd } from "../config/env.js";

export type Mail = { to: string; subject: string; text: string; html?: string };
export type MailResult = { sent: boolean; reason?: "not_configured" | "failed" };

let transport: Transporter | null = null;

export const mailConfigured = () => Boolean(env.SMTP_HOST && env.MAIL_FROM);

function getTransport() {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: !env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transport;
}

export async function sendMail(mail: Mail): Promise<MailResult> {
  if (!mailConfigured()) {
    if (isProd) console.warn(`[mail] SMTP is not configured (SMTP_HOST / MAIL_FROM); "${mail.subject}" was not sent`);
    else console.info(`[mail] SMTP not configured — development copy of the message:\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
    return { sent: false, reason: "not_configured" };
  }
  try {
    await getTransport().sendMail({ from: env.MAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
    return { sent: true };
  } catch (err) {
    console.error(`[mail] sending "${mail.subject}" failed: ${err instanceof Error ? err.message : String(err)}`);
    return { sent: false, reason: "failed" };
  }
}
