import type { RequestHandler } from "express";
import { verifyAccessToken, type AccessClaims } from "../security/tokens.js";
import { unauthorized } from "../utils/errors.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AccessClaims;
    }
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) return next(unauthorized());
  try {
    req.auth = verifyAccessToken(token);
    next();
  } catch {
    next(unauthorized("Invalid or expired access token"));
  }
};

/** Narrowing helper for handlers mounted behind requireAuth. */
export function authOf(req: { auth?: AccessClaims }): AccessClaims {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
