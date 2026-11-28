/**
 * Phases 95–117: work schedule synchronisation, company commands (recall / workstations / meeting),
 * arrival-gated completion and group chat. Uses a throwaway company; SIMULATION_CLOCK pins the
 * simulated time to 10:00 for deterministic schedule checks (dev/test only).
 */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { parseCommand } from "../src/modules/commands/parser.js";
import { buildRoutine, OFF_DUTY } from "../src/simulation/schedule.js";
import { slotFor } from "../src/simulation/routine.js";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let token = "";
let companyId = "";
const emp: Record<string, string> = {};
const email = `p95-${crypto.randomUUID()}@nexxus.test`;
const auth = () => ({ Authorization: `Bearer ${token}` });
const states = async () => Object.fromEntries((await prisma.employeeState.findMany({ where: { employee: { companyId } } })).map((s) => [s.employeeId, s]));

beforeAll(async () => {
  process.env.SIMULATION_CLOCK = "10:00";
  ({ prisma } = await import("../src/lib/prisma.js"));
  app = (await import("../src/app.js")).createApp();
  const res = await request(app).post("/api/v1/auth/register").send({ email, password: "correct-horse-battery", name: "T", companyName: "P95 Co" });
  token = res.body.accessToken;
  companyId = res.body.user.companyId;
  const office = await request(app).post("/api/v1/offices").set(auth()).send({ name: "Schedule Lab" });
  const floorId = office.body.floors[0].id;
  await prisma.company.update({ where: { id: companyId }, data: { defaultOfficeId: office.body.id } });
  for (const [i, key] of ["ceo", "programmer", "designer"].entries()) {
    const role = await prisma.employeeRole.create({ data: { companyId, key, title: key } });
    const desk = await prisma.officeObject.create({ data: { floorId, assetId: "desk-standard", x: -6 + i * 3, z: 0 } });
    emp[key] = (await prisma.employee.create({ data: { companyId, roleId: role.id, name: `${key[0]!.toUpperCase()}${key.slice(1)} Person`, workstationId: desk.id } })).id;
  }
});
afterAll(async () => {
  delete process.env.SIMULATION_CLOCK;
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

describe("command parser (deterministic, ID/EN)", () => {
  const people = [
    { id: "n", name: "Natalie", role: { key: "project-manager", title: "Project Manager" } },
    { id: "a", name: "Arthur", role: { key: "data-entry", title: "Data Entry Specialist" } },
    { id: "k", name: "Kenji Sato", role: { key: "programmer", title: "Full Stack Programmer" } },
    { id: "m", name: "Mira Hartono", role: { key: "designer", title: "UI/UX Designer" } },
  ];
  const rooms = [{ id: "r-meet", name: "Meeting Room", kind: "meeting" }, { id: "r-ceo", name: "CEO Executive Office", kind: "executive" }];
  const p = (t: string) => parseCommand(t, people, rooms);
  it.each([
    ["Semua karyawan datang ke kantor sekarang.", "recall_office", true],
    ["@everyone masuk kantor", "recall_office", true],
    ["Semua kembali ke meja kerja masing-masing.", "return_workstations", true],
    ["Semua karyawan istirahat.", "break", true],
    ["Semua kembali bekerja.", "resume", true],
    ["Everyone report to the office.", "recall_office", true],
    ["All employees return to their workstations.", "return_workstations", true],
    ["Start the company meeting.", "meeting", true],
    ["Resume work.", "resume", true],
  ])("%s → %s", (text, action, everyone) => {
    const r = p(text)!;
    expect(r.action).toBe(action);
    expect(r.everyone).toBe(everyone);
  });
  it("targets named employees and roles", () => {
    expect(p("Programmer dan UI/UX Designer masuk ruang meeting")).toMatchObject({ action: "meeting", everyone: false, roomId: "r-meet" });
    expect(p("Programmer dan UI/UX Designer masuk ruang meeting")!.employeeIds.sort()).toEqual(["k", "m"]);
    expect(p("Natalie datang ke ruangan CEO")).toMatchObject({ action: "move_to", employeeIds: ["n"], roomId: "r-ceo" });
    expect(p("Arthur pergi ke ruang meeting")).toMatchObject({ action: "meeting", employeeIds: ["a"], roomId: "r-meet" });
  });
  it("returns null for ordinary conversation", () => {
    expect(p("Bagaimana progres proyek website?")).toBeNull();
    expect(p("What do you think about the new logo?")).toBeNull();
  });
});

describe("work schedule → routine", () => {
  const at = (start: string, end: string, minute: number) => slotFor(buildRoutine({ start, end, workingDays: [0, 1, 2, 3, 4, 5, 6] }), minute, 0, 1, OFF_DUTY).activity;
  it("is off duty at 10:00 for a 13:00–17:00 shift and working for 08:00–17:00", () => {
    expect(at("13:00", "17:00", 600)).toBe("away");
    expect(at("08:00", "17:00", 600)).not.toBe("away");
    expect(at("08:00", "17:00", 17 * 60 + 30)).toBe("away");
  });
  it("keeps the rest of the team at work during shared breaks (no one falls to off duty)", () => {
    for (let i = 0; i < 9; i++) expect(slotFor(buildRoutine({ start: "08:00", end: "17:00", workingDays: [0, 1, 2, 3, 4, 5, 6] }), 600, i, 9, OFF_DUTY).activity).not.toBe("away");
  });
  it("supports overnight shifts", () => {
    expect(at("22:00", "06:00", 23 * 60)).not.toBe("away");
    expect(at("22:00", "06:00", 3 * 60)).not.toBe("away");
    expect(at("22:00", "06:00", 12 * 60)).toBe("away");
  });
});

describe("scenario A — schedule change applies immediately", () => {
  it("13:00–17:00 at 10:00 → off duty; saving 08:00–17:00 → at work without waiting for a tick", async () => {
    let r = await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "13:00", workdayEnd: "17:00" } });
    expect(r.status).toBe(200);
    let s = await states();
    expect(Object.values(s).every((x) => x.status === "OFFLINE" && x.activity === "away")).toBe(true);
    r = await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "08:00", workdayEnd: "17:00" } });
    expect(r.status).toBe(200);
    s = await states();
    expect(Object.values(s).every((x) => x.status !== "OFFLINE" && x.activity !== "away")).toBe(true);
    const clock = await request(app).get("/api/v1/world/clock").set(auth());
    expect(clock.body).toMatchObject({ timezone: "Asia/Jakarta", shift: "working-hours" });
  });
});

describe("scenario B — recall completes only after actual arrival", () => {
  it("recalls off-duty employees, pins them against the schedule, completes per arrival", async () => {
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "13:00", workdayEnd: "17:00" } }); // off duty now
    const r = await request(app).post("/api/v1/commands").set(auth()).send({ text: "@everyone datang ke kantor sekarang", source: "api" });
    expect(r.body.recognized).toBe(true);
    const cmd = r.body.command;
    expect(cmd.action).toBe("recall_office");
    expect(cmd.status).toBe("IN_PROGRESS");
    expect(cmd.employees).toHaveLength(3);
    expect(cmd.employees.every((x: { status: string }) => x.status === "NAVIGATING")).toBe(true);
    // the schedule (off duty) must not send them home while the command runs
    const { simulationTick } = await import("../src/simulation/routine.js");
    await simulationTick(new Date(), companyId);
    const s = await states();
    expect(s[emp.programmer!]!.status).not.toBe("OFFLINE");
    expect((s[emp.programmer!]!.position as { commandId?: string }).commandId).toBe(cmd.id);
    // arrival of one employee: that one completes, the command does not
    let a = await request(app).post(`/api/v1/commands/${cmd.id}/arrived`).set(auth()).send({ employeeId: emp.programmer });
    expect(a.body.status).toBe("IN_PROGRESS");
    expect(a.body.employees.find((x: { employeeId: string }) => x.employeeId === emp.programmer).status).toBe("COMPLETED");
    for (const id of [emp.ceo, emp.designer]) a = await request(app).post(`/api/v1/commands/${cmd.id}/arrived`).set(auth()).send({ employeeId: id });
    expect(a.body.status).toBe("COMPLETED");
    // recall = overtime: after completion the off-duty schedule keeps them in (attendance override)
    await simulationTick(new Date(), companyId);
    expect((await states())[emp.designer!]!.status).not.toBe("OFFLINE");
    // resume returns to the schedule (off duty at 10:00 for 13–17)
    const resume = await request(app).post("/api/v1/commands").set(auth()).send({ text: "Resume work", source: "api" });
    expect(resume.body.command.status).toBe("COMPLETED");
    expect((await states())[emp.designer!]!.status).toBe("OFFLINE");
  });

  it("records real attendance: scheduled check-in (late at 10:00 for 08:00), check-out, CEO-recall check-in as overtime", async () => {
    const r = await request(app).get("/api/v1/company/attendance").set(auth());
    expect(r.status).toBe(200);
    const mine = r.body.items.filter((x: { employeeId: string }) => x.employeeId === emp.designer);
    // scenario A: 08–17 at 10:00 → checked in late, then 13–17 → checked out (not early: outside that shift)
    expect(mine[0]).toMatchObject({ source: "schedule", late: true, earlyLeave: false });
    expect(mine[0].checkOutAt).not.toBeNull();
    // scenario B: recalled off duty → checked in on actual arrival as overtime; resume → checked out
    const recall = mine.find((x: { source: string }) => x.source === "ceo-recall");
    expect(recall).toMatchObject({ overtime: true });
    expect(recall.checkOutAt).not.toBeNull();
    const hist = await request(app).get("/api/v1/company/schedule-history").set(auth());
    expect(hist.body[0].change).toMatchObject({ workdayStart: "13:00", workdayEnd: "17:00" });
  });

  it("holidays are off duty even inside working hours", async () => {
    const { localDate } = await import("../src/simulation/routine.js");
    const today = localDate(new Date(), "Asia/Jakarta");
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "08:00", workdayEnd: "17:00", holidays: [today] } });
    expect(Object.values(await states()).every((x) => x.status === "OFFLINE")).toBe(true);
    expect((await request(app).get("/api/v1/world/clock").set(auth())).body.shift).toBe("off-duty");
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { holidays: [] } });
    expect(Object.values(await states()).every((x) => x.status !== "OFFLINE")).toBe(true);
  });

  it("with the lifestyle simulation OFF, attendance still follows the schedule and resume/end still work", async () => {
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { simulation: { enabled: false }, workdayStart: "13:00", workdayEnd: "17:00" } });
    expect(Object.values(await states()).every((x) => x.status === "OFFLINE")).toBe(true);
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "08:00", workdayEnd: "17:00" } });
    let s = Object.values(await states());
    expect(s.every((x) => x.activity === "desk" && x.status !== "OFFLINE")).toBe(true); // desk only, no lifestyle breaks
    await request(app).post("/api/v1/commands").set(auth()).send({ action: "end_shift", source: "quick-action" });
    expect(Object.values(await states()).every((x) => x.status === "OFFLINE")).toBe(true);
    await request(app).post("/api/v1/commands").set(auth()).send({ action: "resume", source: "quick-action" });
    s = Object.values(await states());
    expect(s.every((x) => x.status !== "OFFLINE")).toBe(true);
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { simulation: { enabled: true } } });
  });

  it("a meeting with no meeting room is BLOCKED with the actual reason (never faked)", async () => {
    const r = await request(app).post("/api/v1/commands").set(auth()).send({ action: "meeting", source: "quick-action" });
    expect(r.body.command.status).toBe("FAILED");
    expect(r.body.command.employees.every((x: { status: string; reason: string }) => x.status === "BLOCKED" && /meeting room/i.test(x.reason))).toBe(true);
  });
});

describe("group chat", () => {
  it("creates the default groups once (idempotent) with the company group containing everyone", async () => {
    const a = await request(app).get("/api/v1/chat/groups").set(auth());
    const b = await request(app).get("/api/v1/chat/groups").set(auth());
    expect(a.body).toHaveLength(7);
    expect(b.body).toHaveLength(7);
    expect(a.body.find((g: { key: string }) => g.key === "company").members).toHaveLength(3);
  });
  it("executes a command posted in the group and acknowledges it automatically", async () => {
    await request(app).patch("/api/v1/company").set(auth()).send({ settings: { workdayStart: "08:00", workdayEnd: "17:00" } });
    const groups = await request(app).get("/api/v1/chat/groups").set(auth());
    const company = groups.body.find((g: { key: string }) => g.key === "company");
    const r = await request(app).post(`/api/v1/chat/groups/${company.id}/messages`).set(auth()).send({ content: "Semua kembali ke meja kerja" });
    expect(r.status).toBe(201);
    expect(r.body.command.action).toBe("return_workstations");
    expect(r.body.acknowledgement).toMatchObject({ automated: true, commandId: r.body.command.id });
    const msgs = await request(app).get(`/api/v1/chat/groups/${company.id}/messages`).set(auth());
    expect(msgs.body).toHaveLength(2);
  });
  it("plain announcements get no AI replies", async () => {
    const groups = await request(app).get("/api/v1/chat/groups").set(auth());
    const general = groups.body.find((g: { key: string }) => g.key === "general");
    const r = await request(app).post(`/api/v1/chat/groups/${general.id}/messages`).set(auth()).send({ content: "@everyone selamat pagi, semangat hari ini!" });
    expect(r.status).toBe(201);
    expect(r.body.repliesQueued).toBe(0);
  });
});
