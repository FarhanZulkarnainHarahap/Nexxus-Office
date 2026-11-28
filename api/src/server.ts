import http from "node:http";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { attachSockets } from "./sockets/index.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeQueues } from "./queues/index.js";
import { closeEventPublisher } from "./sockets/events.js";

const server = http.createServer(createApp());
const sockets = attachSockets(server);

server.listen(env.PORT, () => logger.info(`nexxus-api listening on :${env.PORT}`));

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  server.close();
  await sockets.close();
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
