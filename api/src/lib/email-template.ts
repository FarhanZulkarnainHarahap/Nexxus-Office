/**
 * Branded HTML for transactional email (password reset and account notices).
 * Table layout with inline styles only, so it renders in Gmail, Outlook and Apple Mail; no images
 * (nothing to block, and image-only mail is a spam signal). Every caller also sends a plain-text part.
 */
import { env } from "../config/env.js";

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type EmailContent = {
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  heading: string;
  /** Plain-text paragraphs; escaped here. */
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Small print under the button, e.g. expiry and "ignore if this wasn't you". */
  note?: string;
  /** Visual tone of the top accent: informational or security alert. */
  tone?: "info" | "alert";
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function renderEmail(c: EmailContent): string {
  const site = env.FRONTEND_URL.replace(/\/+$/, "");
  const accent = c.tone === "alert" ? "#e5484d" : "#d4b98a";
  const paragraphs = c.paragraphs
    .map((p) => `<p style="margin:0 0 16px;font:15px/1.6 ${FONT};color:#2b3a4a;">${escapeHtml(p)}</p>`)
    .join("");
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
        <tr><td align="center" bgcolor="#12304d" style="border-radius:10px;">
          <a href="${escapeHtml(c.button.url)}" target="_blank" style="display:inline-block;padding:14px 28px;font:600 15px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(c.button.label)}</a>
        </td></tr>
      </table>
      <p style="margin:0 0 6px;font:13px/1.5 ${FONT};color:#6b7a8a;">Button not working? Copy this link into your browser:</p>
      <p style="margin:0 0 20px;font:12px/1.5 ${FONT};word-break:break-all;"><a href="${escapeHtml(c.button.url)}" target="_blank" style="color:#2a6496;">${escapeHtml(c.button.url)}</a></p>`
    : "";
  const note = c.note
    ? `<p style="margin:0;padding:14px 16px;background:#f3f6f9;border-radius:8px;font:13px/1.55 ${FONT};color:#4a5a6a;">${escapeHtml(c.note)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(c.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef2f6;">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td bgcolor="#0f1b2d" style="background:#0f1b2d;border-radius:14px 14px 0 0;line-height:0;font-size:0;">
        <img src="${escapeHtml(site)}/email/nexxus-header.gif" width="560" height="140" alt="Nexxus Office"
          style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:14px 14px 0 0;font:800 22px/140px ${FONT};color:#e2ecf5;text-align:center;">
      </td></tr>
      ${c.tone === "alert" ? `<tr><td style="background:${accent};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>` : ""}
      <tr><td style="background:#ffffff;padding:32px;border-radius:0 0 14px 14px;">
        <h1 style="margin:0 0 20px;font:700 22px/1.3 ${FONT};color:#0f1b2d;">${escapeHtml(c.heading)}</h1>
        ${paragraphs}
        ${button}
        ${note}
      </td></tr>
      <tr><td align="center" style="padding:20px 16px 0;font:12px/1.6 ${FONT};color:#8494a5;">
        Sent by Nexxus Office &middot; <a href="${escapeHtml(site)}" target="_blank" style="color:#8494a5;">${escapeHtml(site.replace(/^https?:\/\//, ""))}</a><br>
        This is an automated security message; replies are not read.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}
