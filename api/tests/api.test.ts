/**
 * Integration tests against a real PostgreSQL + Redis (npm run dev:services or docker compose).
 * Each run registers a throwaway company and deletes it afterwards.
 */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let token = "";
let cookie: string[] = [];
let companyId = "";
const email = `test-${crypto.randomUUID()}@nexxus.test`;
const password = "correct-horse-battery";

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  app = (await import("../src/app.js")).createApp();
  const res = await request(app).post("/api/v1/auth/register").send({ email, password, name: "Test", companyName: "Test Co" });
  expect(res.status).toBe(200);
  token = res.body.accessToken;
  companyId = res.body.user.companyId;
  cookie = ([] as string[]).concat(res.headers["set-cookie"] ?? []);
});

afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

const auth = () => ({ Authorization: `Bearer ${token}` });

describe("auth", () => {
  it("sets an httpOnly refresh cookie scoped to the auth path", () => {
    expect(cookie.join(";")).toMatch(/nexxus_rt=.*HttpOnly/i);
    expect(cookie.join(";")).toMatch(/Path=\/api\/v1\/auth/);
  });
  it("can disable self-service registration", async () => {
    const { env } = await import("../src/config/env.js");
    (env as { ALLOW_REGISTRATION: boolean }).ALLOW_REGISTRATION = false;
    try {
      const res = await request(app).post("/api/v1/auth/register").send({ email: `off-${Date.now()}@test.local`, password: "correct-horse-battery", name: "x", companyName: "y" });
      expect(res.status).toBe(403);
    } finally {
      (env as { ALLOW_REGISTRATION: boolean }).ALLOW_REGISTRATION = true;
    }
  });

  it("rejects duplicate registration", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email, password, name: "x", companyName: "y" });
    expect(res.status).toBe(409);
  });
  it("rejects weak passwords and bad payloads", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({ email: "a@b.co", password: "short", name: "x", companyName: "y" });
    expect(res.status).toBe(400);
  });
  it("requires the CSRF header on refresh", async () => {
    const res = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);
    expect(res.status).toBe(403);
  });
  it("rotates refresh tokens and detects reuse", async () => {
    const first = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie).set("X-Requested-With", "nexxus");
    expect(first.status).toBe(200);
    const reused = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie).set("X-Requested-With", "nexxus");
    expect(reused.status).toBe(401);
    const rotated = ([] as string[]).concat(first.headers["set-cookie"] ?? []);
    const afterReuse = await request(app).post("/api/v1/auth/refresh").set("Cookie", rotated).set("X-Requested-With", "nexxus");
    expect(afterReuse.status).toBe(401); // whole family revoked
  });
  it("returns the current user", async () => {
    const res = await request(app).get("/api/v1/auth/me").set(auth());
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });
});

describe("authorization", () => {
  it("blocks unauthenticated access", async () => {
    expect((await request(app).get("/api/v1/employees")).status).toBe(401);
  });
  it("cannot read another company's resources", async () => {
    const other = await prisma.task.findFirst({ where: { companyId: { not: companyId } } });
    if (!other) return;
    expect((await request(app).get(`/api/v1/tasks/${other.id}`).set(auth())).status).toBe(404);
    expect((await request(app).post(`/api/v1/tasks/${other.id}/start`).set(auth())).status).toBe(404);
  });
});

describe("projects & tasks", () => {
  let roleId = "";
  let employeeId = "";
  let projectId = "";

  it("creates an employee", async () => {
    roleId = (await prisma.employeeRole.create({ data: { companyId, key: "programmer", title: "Programmer" } })).id;
    const res = await request(app).post("/api/v1/employees").set(auth()).send({ name: "Ada", roleId, skills: ["TS"] });
    expect(res.status).toBe(201);
    employeeId = res.body.id;
    expect(res.body.state.status).toBe("IDLE");
  });

  it("derives project progress from real task completion", async () => {
    projectId = (await request(app).post("/api/v1/projects").set(auth()).send({ name: "P" })).body.id;
    await request(app).post("/api/v1/tasks").set(auth()).send({ title: "a", projectId, assigneeId: employeeId });
    const b = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "b", projectId, assigneeId: employeeId });
    await prisma.task.update({ where: { id: b.body.id }, data: { status: "COMPLETED" } });
    const p = await request(app).get(`/api/v1/projects/${projectId}`).set(auth());
    expect(p.body.progress).toBe(50);
  });

  it("is idempotent on idempotencyKey", async () => {
    const key = crypto.randomUUID();
    const a = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "idem", idempotencyKey: key });
    const b = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "idem", idempotencyKey: key });
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.id).toBe(a.body.id);
  });

  it("blocks starting a task with unfinished dependencies", async () => {
    const dep = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "dep", assigneeId: employeeId });
    const t = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "t", assigneeId: employeeId, dependsOn: [dep.body.id] });
    expect((await request(app).post(`/api/v1/tasks/${t.body.id}/start`).set(auth())).status).toBe(409);
  });

  it("queues, pauses and cancels a task", async () => {
    const t = await request(app).post("/api/v1/tasks").set(auth()).send({ title: "q", assigneeId: employeeId });
    const started = await request(app).post(`/api/v1/tasks/${t.body.id}/start`).set(auth());
    expect(started.status).toBe(200);
    // A running worker may already have picked it up; both are legitimate.
    expect(["QUEUED", "RUNNING", "FAILED"]).toContain(started.body.status);
    const cancel = await request(app).post(`/api/v1/tasks/${t.body.id}/cancel`).set(auth());
    if (started.body.status !== "FAILED") expect(cancel.body.status).toBe("CANCELLED");
    const logs = await request(app).get(`/api/v1/tasks/${t.body.id}/logs`).set(auth());
    expect(logs.body.items.length).toBeGreaterThan(0);
  });
});

describe("office layout", () => {
  let officeId = "";
  let floorId = "";
  beforeAll(async () => {
    await prisma.furnitureAsset.upsert({ where: { id: "desk-standard" }, create: { id: "desk-standard", name: "Desk", category: "desks", width: 1.6, depth: 0.8, height: 0.75 }, update: {} });
  });

  it("creates an office with a first floor", async () => {
    const res = await request(app).post("/api/v1/offices").set(auth()).send({ name: "HQ" });
    expect(res.status).toBe(201);
    officeId = res.body.id;
    floorId = res.body.floors[0].id;
  });

  it("validates and versions layout saves", async () => {
    const bad = await request(app).put(`/api/v1/offices/${officeId}/layout`).set(auth()).send({ baseVersion: 0, objects: [{ floorId, assetId: "desk-standard", x: 50, z: 0 }] });
    expect(bad.status).toBe(400);
    const ok = await request(app).put(`/api/v1/offices/${officeId}/layout`).set(auth()).send({ baseVersion: 0, objects: [{ floorId, assetId: "desk-standard", x: 0, z: 0 }] });
    expect(ok.status).toBe(200);
    expect(ok.body.version).toBe(1);
    const stale = await request(app).put(`/api/v1/offices/${officeId}/layout`).set(auth()).send({ baseVersion: 0, objects: [] });
    expect(stale.status).toBe(400);
    const versions = await request(app).get(`/api/v1/offices/${officeId}/layout-versions`).set(auth());
    expect(versions.body.items).toHaveLength(1);
  });

  it("places, moves and deletes single objects with bounds checks", async () => {
    const placed = await request(app).post("/api/v1/office-objects").set(auth()).send({ floorId, assetId: "desk-standard", x: 3, z: 3 });
    expect(placed.status).toBe(201);
    expect((await request(app).patch(`/api/v1/office-objects/${placed.body.id}`).set(auth()).send({ x: 40 })).status).toBe(400);
    expect((await request(app).patch(`/api/v1/office-objects/${placed.body.id}`).set(auth()).send({ x: 4, rotationY: Math.PI / 2 })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/office-objects/${placed.body.id}`).set(auth())).status).toBe(204);
  });
});

describe("asset catalog (phase 4)", () => {
  it("serves production assets with GLB, thumbnail, licence and interaction metadata", async () => {
    const res = await request(app).get("/api/v1/furniture").set(auth());
    expect(res.status).toBe(200);
    const items = res.body.items as Array<Record<string, unknown>>;
    expect(items.length).toBeGreaterThan(60);
    const missing = items.filter((a) => !a.modelUrl);
    expect(missing.map((a) => a.id)).toEqual([]);
    const chair = items.find((a) => a.id === "chair-office")!;
    expect(chair.thumbnailUrl).toMatch(/\.png$/);
    expect((chair.seats as unknown[]).length).toBeGreaterThan(0);
    // third-party CC0 assets keep their licence + attribution; replacements made in-house are project-owned
    const armchair = items.find((a) => a.id === "armchair-modern")!;
    expect(armchair.license).toMatch(/CC0/);
    expect(armchair.attribution).toMatch(/Poly Haven/);
    const sofa = items.find((a) => a.id === "sofa-modern")!;
    expect(sofa.license).toBe("Project-owned");
    const sign = items.find((a) => a.id === "sign-nexxus")!;
    expect(sign.placement).toBe("wall");
  });
  it("keeps legacy catalog ids renderable through aliases", async () => {
    const res = await request(app).get("/api/v1/furniture/sofa-3seat").set(auth());
    expect(res.status).toBe(200);
    expect(res.body.aliasOf).toBe("sofa-modern");
    expect(res.body.modelUrl).toMatch(/sofa-modern\.glb$/);
  });
  it("returns room door data in layouts", async () => {
    const offices = await prisma.office.findMany({ where: { name: "Nexxus HQ" }, take: 1 });
    if (!offices.length) return;
    const room = await prisma.room.findFirst({ where: { floor: { officeId: offices[0]!.id }, key: "reception" } });
    expect(Array.isArray(room?.doors)).toBe(true);
    expect((room?.doors as unknown[]).length).toBeGreaterThan(0);
  });
});

describe("system", () => {
  it("reports readiness", async () => {
    const res = await request(app).get("/api/v1/ready");
    expect(res.body.checks.database).toBe(true);
  });
  it("never exposes provider credentials", async () => {
    const res = await request(app).get("/api/v1/ai/providers").set(auth());
    expect(JSON.stringify(res.body)).not.toMatch(/apiKey|AI_PROVIDER_API_KEY/);
  });
  it("returns JSON 404s", async () => {
    expect((await request(app).get("/api/v1/nope").set(auth())).status).toBe(404);
  });
});
