/** Hiring from the UI: roles list, free desks, character model + desk assignment on create. */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";
let auth: Record<string, string> = {};
let roleId = "";
let deskA = "", deskB = "";
const email = `hire-${crypto.randomUUID()}@nexxus.test`;

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  app = (await import("../src/app.js")).createApp();
  const r = await request(app).post("/api/v1/auth/register").send({ email, password: "correct-horse-battery", name: "T", companyName: "Hire Co" });
  companyId = r.body.user.companyId;
  auth = { Authorization: `Bearer ${r.body.accessToken}` };
  roleId = (await prisma.employeeRole.create({ data: { companyId, key: "programmer", title: "Programmer" } })).id;
  const office = await prisma.office.create({ data: { companyId, name: "HQ" } });
  const floor = await prisma.floor.create({ data: { officeId: office.id, level: 1, name: "L1", width: 20, depth: 12 } });
  deskA = (await prisma.officeObject.create({ data: { floorId: floor.id, assetId: "desk-standard", x: -4, z: 0 } })).id;
  deskB = (await prisma.officeObject.create({ data: { floorId: floor.id, assetId: "desk-standard", x: 4, z: 0 } })).id;
  await prisma.officeObject.create({ data: { floorId: floor.id, assetId: "chair-office", x: -4, z: 1 } });
});
afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

describe("hiring", () => {
  it("lists the company's roles and only free desks", async () => {
    const roles = await request(app).get("/api/v1/employees/roles").set(auth);
    expect(roles.status).toBe(200);
    expect(roles.body.items.map((x: { key: string }) => x.key)).toEqual(["programmer"]);
    const desks = await request(app).get("/api/v1/employees/free-desks").set(auth);
    expect(desks.body.items.map((d: { id: string }) => d.id)).toEqual([deskA, deskB]); // chairs are not desks; sorted by x
  });

  it("creates an employee with a character model and the first free desk", async () => {
    const r = await request(app).post("/api/v1/employees").set(auth).send({ name: "Aisyah", roleId, modelUrl: "/models/characters/programmer/programmer.glb", workstation: "auto", skills: ["TypeScript"] });
    expect(r.status).toBe(201);
    expect(r.body.modelUrl).toBe("/models/characters/programmer/programmer.glb");
    expect(r.body.workstationId).toBe(deskA);
    expect(r.body.state).toBeTruthy();
    const desks = await request(app).get("/api/v1/employees/free-desks").set(auth);
    expect(desks.body.items.map((d: { id: string }) => d.id)).toEqual([deskB]);
  });

  it("rejects taken desks, unknown models and foreign roles", async () => {
    expect((await request(app).post("/api/v1/employees").set(auth).send({ name: "B", roleId, workstation: deskA })).status).toBe(400);
    expect((await request(app).post("/api/v1/employees").set(auth).send({ name: "B", roleId, modelUrl: "https://evil.example/x.glb" })).status).toBe(400);
    expect((await request(app).post("/api/v1/employees").set(auth).send({ name: "B", roleId: "nope" })).status).toBe(400);
    const ok = await request(app).post("/api/v1/employees").set(auth).send({ name: "C", roleId, workstation: deskB });
    expect(ok.status).toBe(201);
    expect(ok.body.workstationId).toBe(deskB);
    // all desks taken → "auto" hires without a desk instead of failing
    const none = await request(app).post("/api/v1/employees").set(auth).send({ name: "D", roleId, workstation: "auto" });
    expect(none.status).toBe(201);
    expect(none.body.workstationId).toBeNull();
  });

  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/employees/roles")).status).toBe(401);
  });
});
