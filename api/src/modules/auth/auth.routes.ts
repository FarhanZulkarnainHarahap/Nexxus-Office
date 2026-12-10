import { Router, type Request, type Response, type CookieOptions } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { requireAuth, authOf } from "../../middleware/auth.js";
import { authLimiter } from "../../middleware/rateLimit.js";
import { env, isProd, corsOrigins } from "../../config/env.js";
import { forbidden, unauthorized } from "../../utils/errors.js";
import * as auth from "./auth.service.js";
import * as pw from "./password.service.js";

export const REFRESH_COOKIE = "nexxus_rt";

const cookieOpts = (): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/api/v1/auth",
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
});

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get("user-agent") });

/**
 * CSRF defence for cookie-authenticated endpoints: require a custom header (forces a CORS
 * preflight, which only allow-listed origins pass) and, when present, an allow-listed Origin.
 */
function assertCsrfSafe(req: Request) {
  if (req.get("x-requested-with") !== "nexxus") throw forbidden("Missing CSRF header");
  const origin = req.get("origin");
  if (origin && !corsOrigins.includes(origin)) throw forbidden("Origin not allowed");
}

const sendSession = (res: Response, r: { user: unknown; accessToken: string; refreshToken: string }) => {
  res.cookie(REFRESH_COOKIE, r.refreshToken, cookieOpts());
  res.json({ user: r.user, accessToken: r.accessToken });
};

const password = z.string().min(10, "Password must be at least 10 characters").max(200);
const registerBody = z.object({
  email: z.email().max(200),
  password,
  name: z.string().trim().min(1).max(80),
  companyName: z.string().trim().min(1).max(80),
});
const loginBody = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });

export const authRouter = Router();

authRouter.post("/register", authLimiter, validate({ body: registerBody }), async (req, res) => {
  // Each registration creates a new company; private deployments can switch self-service sign-up off.
  if (!env.ALLOW_REGISTRATION) throw forbidden("Registration is disabled on this server");
  sendSession(res, await auth.register(req.body, meta(req)));
});

authRouter.post("/login", authLimiter, validate({ body: loginBody }), async (req, res) => {
  sendSession(res, await auth.login(req.body, meta(req)));
});

authRouter.post("/refresh", authLimiter, async (req, res) => {
  assertCsrfSafe(req);
  const token = req.cookies?.[REFRESH_COOKIE];
  if (typeof token !== "string") throw unauthorized("No session");
  try {
    sendSession(res, await auth.refresh(token, meta(req)));
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
    throw err;
  }
});

authRouter.post("/logout", async (req, res) => {
  assertCsrfSafe(req);
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
  res.status(204).end();
});

/** Revokes every session of the current user (all devices). */
authRouter.post("/logout-all", requireAuth, async (req, res) => {
  const { sub } = authOf(req);
  const { prisma } = await import("../../lib/prisma.js");
  const r = await prisma.session.updateMany({ where: { userId: sub, revokedAt: null }, data: { revokedAt: new Date() } });
  await prisma.auditLog.create({ data: { userId: sub, action: "auth.logout_all", data: { sessions: r.count } } });
  res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
  res.json({ revoked: r.count });
});

// ── password reset by email, in-app password / email change ──
const forgotBody = z.object({ email: z.email().max(200) });
const resetBody = z.object({ token: z.string().min(20).max(200), password });
const changePasswordBody = z.object({ currentPassword: z.string().min(1).max(200), newPassword: password });
const changeEmailBody = z.object({ currentPassword: z.string().min(1).max(200), email: z.email().max(200) });

/** Always 202 with the same body, whether or not the email has an account (no account enumeration). */
authRouter.post("/forgot-password", authLimiter, validate({ body: forgotBody }), async (req, res) => {
  const { mail } = await pw.requestPasswordReset(req.body.email, meta(req));
  void mail; // sent in the background so the response time doesn't reveal whether the account exists
  res.status(202).json({ ok: true, message: "If an account exists for that email, a reset link is on its way." });
});

authRouter.post("/reset-password", authLimiter, validate({ body: resetBody }), async (req, res) => {
  await pw.resetPassword(req.body.token, req.body.password, meta(req));
  res.status(204).end();
});

/** Changes the password and signs out every other session; the caller receives a fresh session. */
authRouter.post("/change-password", authLimiter, requireAuth, validate({ body: changePasswordBody }), async (req, res) => {
  const user = await pw.changePassword(authOf(req).sub, req.body.currentPassword, req.body.newPassword, meta(req));
  sendSession(res, { user: auth.publicUser(user), ...(await auth.issueSession(user, meta(req))) });
});

authRouter.post("/change-email", authLimiter, requireAuth, validate({ body: changeEmailBody }), async (req, res) => {
  const user = await pw.changeEmail(authOf(req).sub, req.body.currentPassword, req.body.email, meta(req));
  res.json({ user: auth.publicUser(user) });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json(await auth.me(authOf(req).sub));
});
