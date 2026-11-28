/**
 * Always-on service (Railway / any VM): HTTP API + Socket.IO + BullMQ workers + simulation scheduler
 * in one process. The Vercel deployment serves the same HTTP API serverlessly.
 */
import "./server.js";
import "./workers/index.js";
