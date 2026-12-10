/**
 * Phase 6–15 backend tests: files (validation, ownership, traversal-proof keys), company settings,
 * rooms/doors validation, interior design proposal → approve → rollback, data tools producing real
 * spreadsheets, simulation routine, and PM orchestration with an in-process FAKE provider
 * (test-only — production never uses a fake endpoint).
 */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import ExcelJS from "exceljs";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let token = "";
let companyId = "";
const email = `p6-${crypto.randomUUID()}@nexxus.test`;
const auth = () => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  app = (await import("../src/app.js")).createApp();
  const res = await request(app).post("/api/v1/auth/register").send({ email, password: "correct-horse-battery", name: "T", companyName: "P6 Co" });
  token = res.body.accessToken;
  companyId = res.body.user.companyId;
});
afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

describe("files", () => {
  let id = "";
  it("uploads a valid CSV and lists it", async () => {
    const res = await request(app).post("/api/v1/files").set(auth()).attach("files", Buffer.from("name,email\nA,a@x.io\n"), { filename: "people.csv", contentType: "text/csv" });
    expect(res.status).toBe(201);
    id = res.body.items[0].id;
    expect(res.body.items[0].storageKey).toBeUndefined();
    const list = await request(app).get("/api/v1/files").set(auth());
    expect(list.body.total).toBe(1);
  });
  it("rejects disallowed types and spoofed content", async () => {
    expect((await request(app).post("/api/v1/files").set(auth()).attach("files", Buffer.from("MZ"), { filename: "evil.exe", contentType: "application/octet-stream" })).status).toBe(400);
    expect((await request(app).post("/api/v1/files").set(auth()).attach("files", Buffer.from("not a pdf"), { filename: "x.pdf", contentType: "application/pdf" })).status).toBe(400);
  });
  it("sanitizes names (no path traversal) and downloads with auth only", async () => {
    const up = await request(app).post("/api/v1/files").set(auth()).attach("files", Buffer.from("hi"), { filename: "../../etc/passwd.txt", contentType: "text/plain" });
    expect(up.body.items[0].name).not.toContain("/");
    const dl = await request(app).get(`/api/v1/files/${id}/download`).set(auth());
    expect(dl.status).toBe(200);
    expect(dl.text).toContain("a@x.io");
    expect((await request(app).get(`/api/v1/files/${id}/download`)).status).toBe(401);
  });
  it("cannot access another company's file", async () => {
    const other = await prisma.fileObject.findFirst({ where: { companyId: { not: companyId } } });
    if (other) expect((await request(app).get(`/api/v1/files/${other.id}/download`).set(auth())).status).toBe(404);
  });
});

describe("company", () => {
  it("preserves nested simulation preferences and rejects invalid timezones or foreign prayer IDs", async () => {
    expect((await request(app).patch("/api/v1/company").set(auth()).send({ settings: { timezone: "Not/AZone" } })).status).toBe(400);
    expect((await request(app).patch("/api/v1/company").set(auth()).send({ settings: { simulation: { prayerEmployeeIds: ["unknown"] } } })).status).toBe(400);
    expect((await request(app).patch("/api/v1/company").set(auth()).send({ settings: { simulation: { maxCoffee: 1, maxBreaks: 2 } } })).status).toBe(200);
    const res = await request(app).patch("/api/v1/company").set(auth()).send({ settings: { simulation: { enabled: false } } });
    expect(res.body.settings.simulation).toMatchObject({ maxCoffee: 1, maxBreaks: 2, enabled: false });
  });
  it("validates settings and sets the default office", async () => {
    const office = await request(app).post("/api/v1/offices").set(auth()).send({ name: "HQ2" });
    expect((await request(app).patch("/api/v1/company").set(auth()).send({ settings: { bogus: 1 } })).status).toBe(400);
    const ok = await request(app).patch("/api/v1/company").set(auth()).send({ defaultOfficeId: office.body.id, settings: { timezone: "Asia/Jakarta", ai: { maxDelegationDepth: 2 } } });
    expect(ok.status).toBe(200);
    const offices = await request(app).get("/api/v1/offices").set(auth());
    expect(offices.body.items[0].isDefault).toBe(true);
  });
});

describe("rooms, interior design and rollback", () => {
  let officeId = "", floorId = "", roomId = "";
  beforeAll(async () => {
    const o = await request(app).post("/api/v1/offices").set(auth()).send({ name: "Design Lab" });
    officeId = o.body.id;
    floorId = o.body.floors[0].id;
    for (const id of ["desk-standard", "chair-office", "computer-setup", "plant-floor-large", "plant-floor-medium", "lamp-floor-arc", "led-strip"]) {
      const a = await prisma.furnitureAsset.findUnique({ where: { id } });
      expect(a, `catalog asset ${id}`).toBeTruthy();
    }
  });
  it("validates room geometry and requires a door", async () => {
    const bad = await request(app).post(`/api/v1/offices/${officeId}/floors/${floorId}/rooms`).set(auth()).send({ name: "Too big", x: 0, z: 0, width: 40, depth: 6, doors: [] });
    expect(bad.status).toBe(400);
    const ok = await request(app).post(`/api/v1/offices/${officeId}/floors/${floorId}/rooms`).set(auth()).send({ name: "Studio", kind: "programmer", x: 0, z: 0, width: 10, depth: 7, doors: [{ edge: "south", at: 0, width: 1.4 }] });
    expect(ok.status).toBe(201);
    roomId = ok.body.room.id;
  });
  it("generates validated proposals from real catalog assets and applies one with approval", async () => {
    const p = await request(app).post("/api/v1/interior-design/proposals").set(auth()).send({ officeId, roomId, prompt: "Six desks, ergonomic chairs and purple ambient lighting, futuristic" });
    expect(p.status).toBe(201);
    const options = p.body.proposal.options;
    expect(options).toHaveLength(3);
    expect(p.body.proposal.intent.desks).toBe(6);
    const valid = options.findIndex((o: { validation: { ok: boolean } }) => o.validation.ok);
    expect(valid).toBeGreaterThanOrEqual(0);
    const before = await prisma.officeObject.count({ where: { roomId } });
    expect(before).toBe(0); // nothing applied before approval
    const ap = await request(app).post(`/api/v1/interior-design/proposals/${p.body.id}/approve`).set(auth()).send({ optionIndex: valid });
    expect(ap.status).toBe(200);
    expect(await prisma.officeObject.count({ where: { roomId } })).toBeGreaterThan(6);
    expect((await request(app).post(`/api/v1/interior-design/proposals/${p.body.id}/approve`).set(auth()).send({ optionIndex: valid })).status).toBe(409);
    // rollback to the version before the renovation
    const rb = await request(app).post(`/api/v1/offices/${officeId}/layout-versions/${ap.body.version - 1}/rollback`).set(auth());
    expect(rb.status).toBe(200);
    expect(await prisma.officeObject.count({ where: { floor: { officeId } } })).toBe(0);
  });
});

describe("tools (real output)", () => {
  it("profiles and cleans a spreadsheet into real XLSX + CSV files", async () => {
    const tools = await import("../src/ai/tools/index.js");
    const { storeFile } = await import("../src/storage/index.js");
    const f = await storeFile({ companyId, name: "leads.csv", mimeType: "text/csv", data: Buffer.from("Name,Email,Amount\n alice ,ALICE@X.IO,1 000\nalice,alice@x.io,1000\nBob,bad-email,abc\n,,\n"), kind: "upload" });
    const role = await prisma.employeeRole.create({ data: { companyId, key: "data-entry", title: "Data Entry Specialist" } });
    const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Test data worker" } });
    const task = await prisma.task.create({ data: { companyId, title: "clean", assigneeId: employee.id } });
    await prisma.fileObject.update({ where: { id: f.id }, data: { taskId: task.id } });
    const ctx = { companyId, taskId: task.id, projectId: null, employeeId: employee.id, roleKey: "data-entry", log: async () => undefined };
    const { header, rows, profile } = await tools.profileTable(ctx, f);
    expect(profile.rows).toBe(4);
    const out = await tools.cleanTable(ctx, f, header, rows, { normalize: [{ column: "Email", as: "email" }, { column: "Name", as: "titlecase" }, { column: "Amount", as: "number" }], dedupeKeys: ["Email"] });
    expect(out.stats.outputRows).toBe(2);
    expect(out.stats.issues).toBeGreaterThanOrEqual(2);
    const xlsx = out.files.find((x) => x.name.endsWith(".xlsx"))!;
    const { getObject } = await import("../src/storage/index.js");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await getObject(xlsx.storageKey)) as unknown as ArrayBuffer);
    expect(wb.worksheets[0]!.rowCount).toBe(3);
  });
  it("enforces per-role tool permissions", async () => {
    const tools = await import("../src/ai/tools/index.js");
    expect(() => tools.assertTool("researcher", "code.package")).toThrow();
    expect(() => tools.assertTool("programmer", "code.package")).not.toThrow();
  });
});

describe("simulation routine", () => {
  it("staggers shared slots and keeps everyone working by default", async () => {
    const { slotFor, DEFAULT_ROUTINE } = await import("../src/simulation/routine.js");
    expect(slotFor(DEFAULT_ROUTINE, 9 * 60, 0, 9).activity).toBe("desk");
    const coffee = Array.from({ length: 9 }, (_, i) => slotFor(DEFAULT_ROUTINE, 10 * 60 + 5, i, 9).activity);
    expect(coffee.filter((a) => a === "coffee").length).toBeGreaterThan(0);
    expect(coffee.filter((a) => a === "desk").length).toBeGreaterThan(0);
    expect(slotFor(DEFAULT_ROUTINE, 20 * 60, 3, 9).activity).toBe("away");
  });
});

describe("PM orchestration (fake provider, test-only)", () => {
  it("creates subtasks with dependencies, communications and a plan document", async () => {
    const roles = ["project-manager", "designer", "programmer"];
    const emp: Record<string, string> = {};
    for (const key of roles) {
      const r = await prisma.employeeRole.create({ data: { companyId, key, title: key } });
      emp[key] = (await prisma.employee.create({ data: { companyId, roleId: r.id, name: key } })).id;
    }
    const plan = { summary: "Plan", questions: [], tasks: [{ key: "d", title: "Design", description: "x", assigneeRole: "designer", kind: "design", dependsOn: [] }, { key: "c", title: "Build", description: "y", assigneeRole: "programmer", kind: "code", dependsOn: ["d"] }] };
    const fake = { id: "fake", name: "fake", defaultModel: "m", configured: () => true, chat: async () => ({ content: JSON.stringify(plan), model: "m", provider: "fake", latencyMs: 1 }), stream: async () => { throw new Error("n/a"); }, health: async () => ({ ok: true }), probe: async () => { throw new Error("n/a"); } };
    const parent = await prisma.task.create({ data: { companyId, title: "Website", kind: "project_plan", assigneeId: emp["project-manager"] } });
    const { runProjectManager } = await import("../src/ai/orchestration/pm.js");
    const pmRole = await prisma.employee.findUniqueOrThrow({ where: { id: emp["project-manager"]! }, include: { role: true } });
    const out = await runProjectManager({
      task: { id: parent.id, title: parent.title, description: "", kind: "project_plan", projectId: null, input: null, depth: 0, parentId: null },
      employee: { ...pmRole, companyName: "P6" },
      provider: fake as never,
      signal: new AbortController().signal,
      ctx: { companyId, taskId: parent.id, projectId: null, employeeId: emp["project-manager"]!, roleKey: "project-manager", log: async () => undefined },
    });
    expect(out.status).toBe("delegated");
    const subs = await prisma.task.findMany({ where: { parentId: parent.id }, include: { dependsOn: true } });
    expect(subs).toHaveLength(2);
    expect(subs.find((s) => s.title === "Build")!.dependsOn).toHaveLength(1);
    expect(await prisma.agentCommunication.count({ where: { fromId: emp["project-manager"] } })).toBe(2);
    expect(await prisma.fileObject.count({ where: { taskId: parent.id, kind: "deliverable" } })).toBe(1);
  });
  it("refuses delegation beyond the depth limit", async () => {
    const { runProjectManager } = await import("../src/ai/orchestration/pm.js");
    const pm = await prisma.employee.findFirstOrThrow({ where: { companyId, role: { key: "project-manager" } }, include: { role: true } });
    const t = await prisma.task.create({ data: { companyId, title: "Deep", kind: "project_plan", assigneeId: pm.id, depth: 5 } });
    await expect(runProjectManager({ task: { id: t.id, title: "Deep", description: "", kind: "project_plan", projectId: null, input: null, depth: 5, parentId: null }, employee: { ...pm, companyName: "x" }, provider: {} as never, signal: new AbortController().signal, ctx: { companyId, taskId: t.id, projectId: null, employeeId: pm.id, roleKey: "project-manager", log: async () => undefined } })).rejects.toThrow(/depth limit/);
  });
});
