/**
 * Password reset by email and in-app password / email changes.
 *
 *   forgot → a random 256-bit token is emailed as a link (only its SHA-256 is stored), valid
 *            PASSWORD_RESET_TTL_MIN minutes, single use, max 3 requests per account per 15 min;
 *            the response never reveals whether the email exists.
 *   reset  → token claimed atomically, new argon2id hash, every other reset link and every
 *            session of the account revoked (stolen sessions die with the old password).
 *   change → current password required; sessions revoked, a fresh one is issued to the caller.
 */
import crypto from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { env } from "../../config/env.js";
import { sendMail, type MailResult } from "../../lib/mailer.js";
import { renderEmail } from "../../lib/email-template.js";
import { badRequest, conflict } from "../../utils/errors.js";

type Meta = { ip?: string; userAgent?: string };

const sha256 = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const hashPassword = (p: string) => argon2.hash(p, { type: argon2.argon2id });
const audit = (userId: string | null, action: string, meta: Meta, data?: Record<string, unknown>) =>
  prisma.auditLog.create({ data: { userId: userId ?? undefined, action, ip: meta.ip, data: data as object | undefined } });

export const INVALID_LINK = "This reset link is invalid or has expired. Request a new one.";
const PER_WINDOW = 3, WINDOW_MS = 15 * 60_000;

export function resetLink(token: string) {
  return `${env.FRONTEND_URL.replace(/\/+$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
}

/** Stores a new reset token for the user and returns the raw token (only ever sent by email). */
export async function createResetToken(userId: string, meta: Meta = {}) {
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.passwordResetToken.create({
    data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MIN * 60_000), ip: meta.ip },
  });
  return token;
}

/**
 * Starts a reset. Always resolves the same way for unknown and known emails; `mail` is the pending
 * send (the route does not await it, so response time doesn't reveal whether an email was sent).
 */
export async function requestPasswordReset(emailRaw: string, meta: Meta): Promise<{ mail: Promise<MailResult> | null }> {
  const email = emailRaw.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await audit(null, "auth.password_reset_unknown_email", meta, { email });
    return { mail: null };
  }
  const recent = await prisma.passwordResetToken.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - WINDOW_MS) } } });
  if (recent >= PER_WINDOW) {
    await audit(user.id, "auth.password_reset_throttled", meta);
    return { mail: null };
  }
  const token = await createResetToken(user.id, meta);
  await audit(user.id, "auth.password_reset_requested", meta);
  const link = resetLink(token);
  const minutes = env.PASSWORD_RESET_TTL_MIN;
  const mail = sendMail({
    to: user.email,
    subject: "Reset your Nexxus Office password",
    text:
      `Hi ${user.name},\n\nSomeone (hopefully you) asked to reset the password of your Nexxus Office account.\n\n` +
      `Open this link to choose a new password (valid for ${minutes} minutes, usable once):\n${link}\n\n` +
      `If you didn't ask for this, ignore this email — your password stays unchanged.\n`,
    html: renderEmail({
      preheader: `Choose a new password. The link works once and expires in ${minutes} minutes.`,
      heading: "Reset your password",
      paragraphs: [`Hi ${user.name},`, "Someone (hopefully you) asked to reset the password of your Nexxus Office account. Click the button below to choose a new one."],
      button: { label: "Choose a new password", url: link },
      note: `This link is valid for ${minutes} minutes and can be used once. If you didn't ask for a reset, ignore this email; your password stays unchanged.`,
    }),
  });
  return { mail };
}

/** Completes a reset with the emailed token. */
export async function resetPassword(token: string, password: string, meta: Meta) {
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) throw badRequest(INVALID_LINK);
  const passwordHash = await hashPassword(password);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    // claim the token atomically: two concurrent submissions can't both succeed
    const claimed = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    if (claimed.count === 0) throw badRequest(INVALID_LINK);
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
    await tx.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } });
  });
  await audit(row.userId, "auth.password_reset_completed", meta);
}

async function verifyCurrent(userId: string, currentPassword: string, meta: Meta) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await argon2.verify(user.passwordHash, currentPassword))) {
    await audit(userId, "auth.password_check_failed", meta);
    throw badRequest("Current password is incorrect");
  }
  return user;
}

/** In-app change: revokes every session and reset link; the caller gets a fresh session. */
export async function changePassword(userId: string, currentPassword: string, newPassword: string, meta: Meta) {
  const user = await verifyCurrent(userId, currentPassword, meta);
  if (await argon2.verify(user.passwordHash, newPassword)) throw badRequest("The new password must be different from the current one");
  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
  ]);
  await audit(userId, "auth.password_changed", meta);
  void sendMail({
    to: user.email,
    subject: "Your Nexxus Office password was changed",
    text: `Hi ${user.name},\n\nThe password of your Nexxus Office account was just changed and every other session was signed out.\nIf this wasn't you, reset your password right away from the sign-in page.\n`,
    html: renderEmail({
      tone: "alert",
      preheader: "Your Nexxus Office password was just changed.",
      heading: "Your password was changed",
      paragraphs: [`Hi ${user.name},`, "The password of your Nexxus Office account was just changed, and every other session was signed out."],
      button: { label: "Go to sign in", url: `${env.FRONTEND_URL.replace(/\/+$/, "")}/login` },
      note: "If this wasn't you, use \"Forgot password?\" on the sign-in page right away to take your account back.",
    }),
  });
  return user;
}

/** Changes the sign-in email (current password required); the old address is notified. */
export async function changeEmail(userId: string, currentPassword: string, newEmailRaw: string, meta: Meta) {
  const user = await verifyCurrent(userId, currentPassword, meta);
  const email = newEmailRaw.trim().toLowerCase();
  if (email === user.email) throw badRequest("That is already your email");
  if (await prisma.user.findUnique({ where: { email } })) throw conflict("An account with this email already exists");
  const updated = await prisma.user.update({ where: { id: userId }, data: { email } });
  await audit(userId, "auth.email_changed", meta, { from: user.email, to: email });
  void sendMail({
    to: user.email,
    subject: "Your Nexxus Office sign-in email was changed",
    text: `Hi ${user.name},\n\nThe sign-in email of your Nexxus Office account was changed to ${email}.\nIf this wasn't you, contact your administrator immediately.\n`,
    html: renderEmail({
      tone: "alert",
      preheader: `Your Nexxus Office sign-in email is now ${email}.`,
      heading: "Your sign-in email was changed",
      paragraphs: [`Hi ${user.name},`, `The sign-in email of your Nexxus Office account was changed to ${email}. From now on, sign in with that address.`],
      note: "If this wasn't you, contact your administrator immediately.",
    }),
  });
  return updated;
}
