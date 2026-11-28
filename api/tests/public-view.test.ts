/** Public viewer: read-only showcase of one company's office + people, off unless configured. */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let env: typeof import("../src/config/env.js").env;
let companyId = "";
const email = `pub-${crypto.randomUUID()}@nexxus.test`;

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  ({ env } = await import("../src/config/env.js"));
  app = (await import("../src/app.js")).createApp();
  const r = await request(app).post("/api/v1/auth/register").send({ email, password: "correct-horse-battery", name: "T", companyName: "Pub Co" });
  companyId = r.body.user.companyId;
  const auth = { Authorization: `Bearer ${r.body.accessToken}` };
  const office = await request(app).post("/api/v1/offices").set(auth).send({ name: "Showcase" });
  await prisma.company.update({ where: { id: companyId }, data: { defaultOfficeId: office.body.id } });
  const role = await prisma.employeeRole.create({ data: { companyId, key: "programmer", title: "Programmer" } });
  await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Secret Keeper", personality: "private notes", instructions: "do not leak", state: { create: { status: "WORKING", currentTaskId: "task-123", activity: "desk" } } } });
});
afterAll(async () => {
  env.PUBLIC_VIEW_COMPANY_ID = "";
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

describe("public viewer", () => {
  it("is off (404) unless PUBLIC_VIEW_COMPANY_ID is set", async () => {
    env.PUBLIC_VIEW_COMPANY_ID = "";
    expect((await request(app).get("/api/v1/public/office")).status).toBe(404);
  });
  it("serves the showcase office, layout, furniture and people without a login, read-only and redacted", async () => {
    env.PUBLIC_VIEW_COMPANY_ID = companyId;
    const office = await request(app).get("/api/v1/public/office");
    expect(office.status).toBe(200);
    expect(office.body.items[0].name).toBe("Showcase");
    expect((await request(app).get("/api/v1/public/office/layout")).status).toBe(200);
    expect((await request(app).get("/api/v1/public/furniture")).status).toBe(200);
    const emps = await request(app).get("/api/v1/public/employees");
    expect(emps.status).toBe(200);
    const e = emps.body.items[0];
    expect(e).toMatchObject({ name: "Secret Keeper", personality: "", currentTask: null });
    expect(e.instructions).toBeUndefined();
    expect(e.state).toMatchObject({ status: "WORKING", currentTaskId: "hidden" });
    expect(JSON.stringify(emps.body)).not.toMatch(/do not leak|private notes|task-123/);
  });
  it("everything else still requires a login", async () => {
    for (const p of ["/api/v1/employees", "/api/v1/tasks", "/api/v1/chat/groups", "/api/v1/commands", "/api/v1/company"]) expect((await request(app).get(p)).status).toBe(401);
    expect((await request(app).post("/api/v1/public/employees")).status).toBe(401); // no public writes
  });
});
