import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const skip = () => env.NODE_ENV === "test";

export const apiLimiter = rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false, skip });
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip,
  message: { error: { code: "rate_limited", message: "Too many authentication attempts. Try again later." } },
});
