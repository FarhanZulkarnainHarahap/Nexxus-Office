import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { corsOrigins } from "../config/env.js";
import { verifyAccessToken } from "../security/tokens.js";
import { createRedis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { EVENTS_CHANNEL, setLocalEventSink, type EventEnvelope } from "./events.js";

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
  });

  const deliver = (e: EventEnvelope) => {
    const room = e.userId ? `user:${e.userId}` : `company:${e.companyId}`;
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
