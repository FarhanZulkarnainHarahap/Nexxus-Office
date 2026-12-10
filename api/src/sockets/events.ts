import crypto from "node:crypto";
import type { Redis } from "ioredis";
import { createRedis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";

/** Event names shared with the frontend (keep in sync with web/src/types/events.ts). */
export type EventName =
  | "company:schedule-updated"
  | "command:updated"
  | "group:message"
  | "employee:status"
  | "employee:activity"
  | "employee:location"
  | "employee:communication"
  | "task:created"
  | "task:queued"
  | "task:started"
  | "task:progress"
  | "task:completed"
  | "task:failed"
  | "task:updated"
  | "task:approval-required"
  | "task:input-required"
  | "project:updated"
  | "chat:message"
  | "chat:stream"
  | "office:layout-updated"
  | "notification:created"
  | "activity:created"
  | "provider:status"
  | "agent:execution";

export type EventEnvelope = {
  id: string;
  type: EventName;
  companyId: string;
  /** Optional: deliver only to this user's room. */
  userId?: string;
  at: string;
  data: unknown;
};

export const EVENTS_CHANNEL = "nexxus:events";

let pub: Redis | null = null;
let localSink: ((e: EventEnvelope) => void) | null = null;

/** The API process registers a local sink so events still reach sockets when Redis is down. */
export function setLocalEventSink(fn: (e: EventEnvelope) => void) {
  localSink = fn;
}

export async function publishEvent(companyId: string, type: EventName, data: unknown, userId?: string) {
  const envelope: EventEnvelope = { id: crypto.randomUUID(), type, companyId, userId, at: new Date().toISOString(), data };
  pub ??= createRedis("events-pub");
  try {
    if (pub.status !== "ready") await waitReady(pub, 2000);
    await pub.publish(EVENTS_CHANNEL, JSON.stringify(envelope));
  } catch (err) {
    if (localSink) localSink(envelope);
    else logger.warn({ err: (err as Error).message, type }, "event dropped: redis unavailable");
  }
  return envelope;
}

function waitReady(client: Redis, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => {
      client.off("ready", ok);
      reject(new Error(`redis ${client.status}`));
    }, timeoutMs);
    const ok = () => {
      clearTimeout(t);
      resolve();
    };
    client.once("ready", ok);
  });
}

export async function closeEventPublisher() {
  await pub?.quit().catch(() => undefined);
  pub = null;
}
