import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.url().default("http://localhost:3000"),
  CORS_ORIGINS: z.string().default(""),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
  /** Self-service sign-up (creates a new company). Set to "false" for private deployments. */
  ALLOW_REGISTRATION: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  AI_PROVIDER_BASE_URL: z.string().default(""),
  AI_PROVIDER_API_KEY: z.string().default(""),
  AI_DEFAULT_MODEL: z.string().default(""),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  /**
   * OpenHands agent-server (isolated coding sandbox). All three of URL, session key and relay URL
   * must be set to enable it; otherwise the Programmer falls back to generate-only code packages.
   */
  OPENHANDS_URL: z.string().default(""),
  OPENHANDS_SESSION_API_KEY: z.string().default(""),
  /** Where the sandbox reaches the worker's LLM relay, e.g. http://worker:4100/v1. */
  OPENHANDS_LLM_RELAY_URL: z.string().default(""),
  /** Port of the worker's LLM relay (0 = off). It must never be published outside Docker. */
  OPENHANDS_LLM_RELAY_PORT: z.coerce.number().int().min(0).max(65535).default(0),
  /** Model routed through 9router for coding runs (empty = AI_DEFAULT_MODEL). */
  OPENHANDS_MODEL: z.string().default(""),
  OPENHANDS_WORKSPACE_ROOT: z.string().default("/workspace/nexxus"),
  OPENHANDS_MAX_MINUTES: z.coerce.number().int().min(1).max(240).default(12),
  OPENHANDS_MAX_ITERATIONS: z.coerce.number().int().min(5).max(500).default(150),
  OPENHANDS_MAX_LLM_CALLS: z.coerce.number().int().min(5).max(5000).default(300),
  /** Input + output tokens one coding run may spend through the relay. */
  OPENHANDS_MAX_TOKENS: z.coerce.number().int().min(10_000).default(6_000_000),
  /** Durable execution evidence is retained for this many days. */
  EXECUTION_EVENT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  // "local" = disk (use a persistent, backed-up volume); "db" = bytes in PostgreSQL (serverless hosts without a disk).
  STORAGE_DRIVER: z.enum(["local", "db"], { error: 'STORAGE_DRIVER must be "local" or "db"' }).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./uploads"),
  /** Company shown read-only to visitors without a login (3D office + people). Unset = public view off. */
  PUBLIC_VIEW_COMPANY_ID: z.string().max(64).default(""),
  /** Outgoing mail (password reset links). Unset SMTP_HOST = email off (development prints the link to the API log). */
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  /** "true" = implicit TLS (port 465); otherwise STARTTLS is required when the server offers it. */
  SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  /** Sender, e.g. "Nexxus Office <no-reply@example.com>". */
  MAIL_FROM: z.string().default(""),
  /** Minutes a password reset link stays valid. */
  PASSWORD_RESET_TTL_MIN: z.coerce.number().int().min(5).max(1440).default(30),
}).superRefine((v, ctx) => {
  if (v.NODE_ENV !== "production") return;
  for (const k of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"] as const) {
    if (v[k].startsWith("change-me")) ctx.addIssue({ code: "custom", path: [k], message: `${k} still has the example value; generate a random secret` });
  }
  if (v.JWT_ACCESS_SECRET === v.JWT_REFRESH_SECRET) ctx.addIssue({ code: "custom", path: ["JWT_REFRESH_SECRET"], message: "Access and refresh secrets must differ" });
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
export const corsOrigins = [env.FRONTEND_URL, ...env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)];
