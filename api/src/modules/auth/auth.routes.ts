import { Router, type Request, type Response, type CookieOptions } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { requireAuth, authOf } from "../../middleware/auth.js";
import { authLimiter } from "../../middleware/rateLimit.js";
import { env, isProd, corsOrigins } from "../../config/env.js";
import { forbidden, unauthorized } from "../../utils/errors.js";
import * as auth from "./auth.service.js";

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

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json(await auth.me(authOf(req).sub));
});
