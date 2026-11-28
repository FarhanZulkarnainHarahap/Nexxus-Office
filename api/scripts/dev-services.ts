/**
 * Local development fallback when Docker is unavailable: runs a real PostgreSQL
 * (embedded-postgres binaries) and a real Redis (redis-memory-server) without root.
 * Production uses docker-compose / managed services instead.
 */
import path from "node:path";
import fs from "node:fs";
import EmbeddedPostgres from "embedded-postgres";
import { RedisMemoryServer } from "redis-memory-server";

const dataDir = path.resolve(".dev-data/pg");
const firstRun = !fs.existsSync(path.join(dataDir, "PG_VERSION"));

const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "nexxus", password: "nexxus", port: 5432, persistent: true });
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) await pg.createDatabase("nexxus");
console.log("PostgreSQL ready on :5432 (db nexxus, data in .dev-data/pg)");

const redis = new RedisMemoryServer({ instance: { port: 6379, args: ["--appendonly", "yes", "--dir", path.resolve(".dev-data")] } });
await redis.start();
console.log(`Redis ready on :${await redis.getPort()}`);

const stop = async () => {
  await redis.stop();
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
