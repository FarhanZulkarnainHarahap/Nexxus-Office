import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createServer } from "node:http";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";
let otherCompanyId = "";
let token = "";
let otherToken = "";

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  app = (await import("../src/app.js")).createApp();
  const a = await request(app).post("/api/v1/auth/register").send({ email: `events-${crypto.randomUUID()}@nexxus.test`, password: "correct-horse-battery", name: "Event owner", companyName: "Events Co" });
  const b = await request(app).post("/api/v1/auth/register").send({ email: `events-other-${crypto.randomUUID()}@nexxus.test`, password: "correct-horse-battery", name: "Other owner", companyName: "Other Co" });
  token = a.body.accessToken; companyId = a.body.user.companyId;
  otherToken = b.body.accessToken; otherCompanyId = b.body.user.companyId;
});
afterAll(async () => {
  await prisma.company.deleteMany({ where: { id: { in: [companyId, otherCompanyId].filter(Boolean) } } }).catch(() => undefined);
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeEventPublisher();
  await prisma.$disconnect();
});

describe("execution event replay", () => {
  it("replays ordered, paginated events only to their tenant", async () => {
    const { recordExecutionEvent } = await import("../src/ai/runtime/execution-events.js");
    const one = await recordExecutionEvent({ companyId, type: "agent.execution.started", payload: { step: 1 } });
    const two = await recordExecutionEvent({ companyId, type: "agent.execution.completed", payload: { step: 2 } });
    await recordExecutionEvent({ companyId: otherCompanyId, type: "agent.execution.started", payload: { secret: "other-tenant" } });
    const headers = { Authorization: `Bearer ${token}` };
    const replay = await request(app).get(`/api/v1/events/replay?after=${one.sequence}&limit=1`).set(headers);
    expect(replay.status).toBe(200);
    expect(replay.body.items).toHaveLength(1);
    expect(replay.body.items[0]).toMatchObject({ id: two.id, sequence: two.sequence, companyId });
    expect(replay.body.nextAfter).toBe(two.sequence);
    const other = await request(app).get("/api/v1/events/replay?after=0&limit=100").set({ Authorization: `Bearer ${otherToken}` });
    expect(other.status).toBe(200);
    expect(other.body.items).toHaveLength(1);
    expect(other.body.items[0].companyId).toBe(otherCompanyId);
    expect(other.body.items[0].payload).toMatchObject({ secret: "[redacted]" });
  });

  it("replays durable execution events through an authenticated Socket.IO reconnect", async () => {
    const { recordExecutionEvent } = await import("../src/ai/runtime/execution-events.js");
    const event = await recordExecutionEvent({ companyId, type: "agent.execution.resumed", payload: { source: "socket-test" } });
    const server = createServer(app);
    const { attachSockets } = await import("../src/sockets/index.js");
    const sockets = attachSockets(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const { io } = await import("../../web/node_modules/socket.io-client/build/esm/index.js");
    const client = io(`http://127.0.0.1:${port}`, { transports: ["websocket"], auth: { token, lastExecutionSequence: event.sequence - 1 }, reconnection: false });
    try {
      const received = await new Promise<unknown>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("execution event was not replayed")), 5000);
        client.on("agent:execution", (value: unknown) => { clearTimeout(timeout); resolve(value); });
        client.on("connect_error", reject);
      });
      expect(received).toMatchObject({ id: event.id, companyId, sequence: event.sequence, type: "agent.execution.resumed" });
      const live = new Promise<unknown>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("live execution event was not streamed")), 5000);
        client.once("agent:execution", (value: unknown) => { clearTimeout(timeout); resolve(value); });
      });
      const next = await recordExecutionEvent({ companyId, type: "agent.progress.updated", payload: { measuredOutputChars: 400 } });
      expect(await live).toMatchObject({ id: next.id, sequence: next.sequence, type: "agent.progress.updated" });
    } finally {
      client.disconnect();
      await sockets.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
