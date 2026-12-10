import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { corsOrigins } from "../config/env.js";
import { verifyAccessToken } from "../security/tokens.js";
import { createRedis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { EVENTS_CHANNEL, setLocalEventSink, type EventEnvelope } from "./events.js";
import { prisma } from "../lib/prisma.js";

export function attachSockets(server: HttpServer) {
  const io = new Server(server, {
    cors: { origin: corsOrigins, credentials: true },
    pingInterval: 20_000,
    pingTimeout: 15_000,
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000 },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") return next(new Error("unauthorized"));
    try {
      socket.data.auth = verifyAccessToken(token);
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const { sub, cid } = socket.data.auth as { sub: string; cid: string };
    // Rooms are derived from the verified token only; clients cannot join arbitrary rooms.
    void socket.join([`company:${cid}`, `user:${sub}`]);
    socket.emit("session:ready", { at: new Date().toISOString(), recovered: socket.recovered });
    // Socket.IO recovery is short-lived. This durable replay also covers server restarts and longer gaps.
    const requestedAfter = Number(socket.handshake.auth?.lastExecutionSequence ?? 0);
    const after = Number.isSafeInteger(requestedAfter) && requestedAfter >= 0 ? requestedAfter : 0;
    void prisma.agentExecutionEvent.findMany({ where: { companyId: cid, sequence: { gt: after } }, orderBy: { sequence: "asc" }, take: 200 })
      .then(items => { for (const item of items) socket.emit("agent:execution", item); })
      .catch(err => logger.warn({ err: err instanceof Error ? err.message : String(err), companyId: cid }, "execution-event replay failed"));
  });

  const deliver = (e: EventEnvelope) => {
    const room = e.userId ? `user:${e.userId}` : `company:${e.companyId}`;
    // Durable execution records already carry their own id, sequence and timestamp. Keep the
    // live Redis contract identical to reconnect replay so clients can deduplicate by sequence.
    if (e.type === "agent:execution") {
      io.to(room).emit(e.type, e.data);
      return;
    }
    io.to(room).emit(e.type, { id: e.id, at: e.at, data: e.data });
  };
  setLocalEventSink(deliver);

  const sub = createRedis("events-sub");
  sub.subscribe(EVENTS_CHANNEL).catch((err) => logger.warn({ err: err.message }, "event subscription failed"));
  sub.on("message", (_channel, raw) => {
    try {
      deliver(JSON.parse(raw) as EventEnvelope);
    } catch (err) {
      logger.warn({ err }, "bad event payload");
    }
  });

  return {
    io,
    close: async () => {
      await sub.quit().catch(() => undefined);
      await new Promise<void>((r) => io.close(() => r()));
    },
  };
}
