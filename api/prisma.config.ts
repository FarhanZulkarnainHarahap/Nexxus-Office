import { existsSync } from "node:fs";
import { defineConfig, env } from "prisma/config";

// Prisma 7 no longer auto-loads .env; use Node's built-in loader for local development.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx --env-file=.env prisma/seed.ts" },
  // CLI migrations use the direct Prisma Postgres endpoint. The application uses the
  // pooled DATABASE_URL through @prisma/adapter-pg.
  datasource: { url: process.env.DIRECT_URL || env("DATABASE_URL") },
});
