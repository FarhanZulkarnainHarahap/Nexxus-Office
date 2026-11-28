import { Redis, type RedisOptions } from "ioredis";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

const base: RedisOptions = { maxRetriesPerRequest: null, lazyConnect: false };

/** Creates a new Redis connection. BullMQ and pub/sub each need their own. */
export function createRedis(name: string): Redis {
  const client = new Redis(env.REDIS_URL, { ...base, connectionName: `nexxus:${name}` });
  let warned = false;
  client.on("error", (err) => {
    if (!warned) logger.warn({ err: err.message, name }, "redis connection error");
    warned = true;
  });
  client.on("ready", () => {
    warned = false;
  });
  return client;
}
