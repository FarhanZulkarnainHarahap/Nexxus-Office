import crypto from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { env } from "../../config/env.js";
import { hashRefreshToken, newRefreshToken, signAccessToken } from "../../security/tokens.js";
import { conflict, unauthorized } from "../../utils/errors.js";

type Meta = { ip?: string; userAgent?: string };

export const publicUser = (u: { id: string; email: string; name: string; role: string; companyId: string }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  companyId: u.companyId,
});

export async function issueSession(user: { id: string; companyId: string; role: string }, meta: Meta, familyId: string = crypto.randomUUID()) {
  const refreshToken = newRefreshToken();
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId,
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 255),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
    },
  });
  const accessToken = signAccessToken({ sub: user.id, cid: user.companyId, role: user.role });
  return { accessToken, refreshToken, session };
}

export async function register(input: { email: string; password: string; name: string; companyName: string }, meta: Meta) {
  const email = input.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw conflict("An account with this email already exists");
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const user = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({ data: { name: input.companyName } });
    return tx.user.create({ data: { email, name: input.name, passwordHash, role: "OWNER", companyId: company.id } });
  });
  await prisma.auditLog.create({ data: { userId: user.id, action: "auth.register", ip: meta.ip } });
  return { user: publicUser(user), ...(await issueSession(user, meta)) };
}

// Pre-computed hash used to equalise timing when the email does not exist.
const dummyHash = argon2.hash("nexxus-timing-equaliser", { type: argon2.argon2id });

export async function login(input: { email: string; password: string }, meta: Meta) {
  const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
  const ok = user ? await argon2.verify(user.passwordHash, input.password) : (await argon2.verify(await dummyHash, input.password), false);
  if (!user || !ok) {
    await prisma.auditLog.create({ data: { userId: user?.id, action: "auth.login_failed", ip: meta.ip, data: { email: input.email.toLowerCase() } } });
    throw unauthorized("Invalid email or password");
  }
  await prisma.auditLog.create({ data: { userId: user.id, action: "auth.login", ip: meta.ip } });
  return { user: publicUser(user), ...(await issueSession(user, meta)) };
}

/**
 * Rotates a refresh token. Presenting an already-rotated token is treated as theft:
 * the whole token family is revoked.
 */
export async function refresh(token: string, meta: Meta) {
  const existing = await prisma.session.findUnique({ where: { tokenHash: hashRefreshToken(token) }, include: { user: true } });
  if (!existing) throw unauthorized("Invalid refresh token");
  if (existing.revokedAt) {
    await prisma.session.updateMany({ where: { familyId: existing.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.auditLog.create({ data: { userId: existing.userId, action: "auth.refresh_reuse_detected", ip: meta.ip } });
    throw unauthorized("Refresh token reuse detected; please sign in again");
  }
  if (existing.expiresAt < new Date()) throw unauthorized("Session expired");

  const next = await issueSession(existing.user, meta, existing.familyId);
  // Conditional update guards against two concurrent refreshes both succeeding.
  const revoked = await prisma.session.updateMany({
    where: { id: existing.id, revokedAt: null },
    data: { revokedAt: new Date(), replacedBy: next.session.id },
  });
  if (revoked.count === 0) {
    await prisma.session.updateMany({ where: { familyId: existing.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized("Refresh token reuse detected; please sign in again");
  }
  return { user: publicUser(existing.user), ...next };
}

export async function logout(token: string | undefined) {
  if (!token) return;
  const s = await prisma.session.findUnique({ where: { tokenHash: hashRefreshToken(token) } });
  if (s) await prisma.session.updateMany({ where: { familyId: s.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { company: true } });
  if (!user) throw unauthorized();
  const { company } = user;
  return { user: publicUser(user), company: { id: company.id, name: company.name, level: company.level, xp: company.xp } };
}
