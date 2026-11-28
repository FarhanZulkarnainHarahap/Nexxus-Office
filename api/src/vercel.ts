/**
 * Vercel serverless entry: the HTTP API only. Long-running parts (BullMQ workers, the 30 s simulation
 * scheduler, Socket.IO) run in the always-on service (`src/all.ts`, e.g. on Railway). Events published
 * here travel through Redis to that service's sockets.
 */
import { createApp } from "./app.js";

export default createApp();
