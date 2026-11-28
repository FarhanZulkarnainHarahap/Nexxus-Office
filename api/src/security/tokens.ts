import crypto from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";

export type AccessClaims = { sub: string; cid: string; role: string };

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as SignOptions["expiresIn"],
    issuer: "nexxus-api",
    audience: "nexxus-web",
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "nexxus-api", audience: "nexxus-web" });
  if (typeof payload === "string") throw new Error("invalid token payload");
  return { sub: String(payload.sub), cid: String(payload.cid), role: String(payload.role) };
}

/** Opaque refresh token: random bytes; only the HMAC hash is persisted. */
export function newRefreshToken(): string {
  return crypto.randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return crypto.createHmac("sha256", env.JWT_REFRESH_SECRET).update(token).digest("hex");
}
