/**
 * Password reset by email + in-app password / email change (real PostgreSQL; run with a LOCAL DATABASE_URL).
 * SMTP is not configured in tests, so the emailed token is created through the service helper.
 */
import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let pw: typeof import("../src/modules/auth/password.service.js");
let companyId = "", userId = "", token = "";
const email = `reset-${crypto.randomUUID()}@nexxus.test`;
let password = "original-password-1";

beforeAll(async () => {
  ({ prisma } = await import("../src/lib/prisma.js"));
  pw = await import("../src/modules/auth/password.service.js");
  app = (await import("../src/app.js")).createApp();
  const res = await request(app).post("/api/v1/auth/register").send({ email, password, name: "Reset", companyName: "Reset Co" });
  expect(res.status).toBe(200);
  token = res.body.accessToken; companyId = res.body.user.companyId; userId = res.body.user.id;
});

afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
  const { closeQueues } = await import("../src/queues/index.js");
  const { closeEventPublisher } = await import("../src/sockets/events.js");
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
});

const login = (e: string, p: string) => request(app).post("/api/v1/auth/login").send({ email: e, password: p });

describe("forgot password", () => {
  it("answers the same for known and unknown emails, and only stores a token for a real account", async () => {
    const before = await prisma.passwordResetToken.count({ where: { userId } });
    const known = await request(app).post("/api/v1/auth/forgot-password").send({ email: email.toUpperCase() });
    const unknown = await request(app).post("/api/v1/auth/forgot-password").send({ email: `nobody-${crypto.randomUUID()}@nexxus.test` });
    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    expect(await prisma.passwordResetToken.count({ where: { userId } })).toBe(before + 1);
    const row = await prisma.passwordResetToken.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    expect(row!.tokenHash).toMatch(/^[0-9a-f]{64}$/); // only the hash is stored
  });
  it("throttles to 3 links per account per 15 minutes", async () => {
    for (let i = 0; i < 4; i++) await request(app).post("/api/v1/auth/forgot-password").send({ email });
    const recent = await prisma.passwordResetToken.count({ where: { userId, createdAt: { gt: new Date(Date.now() - 15 * 60_000) } } });
    expect(recent).toBe(3);
  });
  it("builds the link on the web app's reset page", () => {
    expect(pw.resetLink("abc")).toMatch(/\/reset-password\?token=abc$/);
  });
});

describe("reset password", () => {
  it("rejects unknown, expired and weak inputs", async () => {
    expect((await request(app).post("/api/v1/auth/reset-password").send({ token: "x".repeat(43), password: "another-password-1" })).status).toBe(400);
    const t = await pw.createResetToken(userId);
    await prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).post("/api/v1/auth/reset-password").send({ token: t, password: "another-password-1" })).status).toBe(400);
    const t2 = await pw.createResetToken(userId);
    expect((await request(app).post("/api/v1/auth/reset-password").send({ token: t2, password: "short" })).status).toBe(400);
  });
  it("sets the new password once, revokes sessions and other links", async () => {
    const t = await pw.createResetToken(userId);
    const other = await pw.createResetToken(userId);
    const res = await request(app).post("/api/v1/auth/reset-password").send({ token: t, password: "reset-password-22" });
    expect(res.status).toBe(204);
    expect((await login(email, password)).status).toBe(401);
    expect((await login(email, "reset-password-22")).status).toBe(200);
    password = "reset-password-22";
    expect((await request(app).post("/api/v1/auth/reset-password").send({ token: t, password: "again-password-33" })).status).toBe(400); // single use
    expect((await request(app).post("/api/v1/auth/reset-password").send({ token: other, password: "again-password-33" })).status).toBe(400); // siblings revoked
    // the registration session was revoked by the reset; only the login above is still active
    expect(await prisma.session.count({ where: { userId, revokedAt: null } })).toBe(1);
  });
});

describe("change password and email (signed in)", () => {
  beforeAll(async () => {
    token = (await login(email, password)).body.accessToken;
  });
  const auth = () => ({ Authorization: `Bearer ${token}` });
  it("requires the current password and a different, strong new one", async () => {
    expect((await request(app).post("/api/v1/auth/change-password").set(auth()).send({ currentPassword: "wrong-password-0", newPassword: "changed-password-44" })).status).toBe(400);
    expect((await request(app).post("/api/v1/auth/change-password").set(auth()).send({ currentPassword: password, newPassword: password })).status).toBe(400);
    expect((await request(app).post("/api/v1/auth/change-password").set(auth()).send({ currentPassword: password, newPassword: "short" })).status).toBe(400);
    expect((await request(app).post("/api/v1/auth/change-password").send({ currentPassword: password, newPassword: "changed-password-44" })).status).toBe(401);
  });
  it("changes the password, revokes old sessions and returns a fresh one", async () => {
    const res = await request(app).post("/api/v1/auth/change-password").set(auth()).send({ currentPassword: password, newPassword: "changed-password-44" });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(([] as string[]).concat(res.headers["set-cookie"] ?? []).join(";")).toMatch(/nexxus_rt=/);
    expect((await login(email, password)).status).toBe(401);
    password = "changed-password-44";
    expect((await prisma.session.count({ where: { userId, revokedAt: null } }))).toBe(1);
    token = res.body.accessToken;
  });
  it("changes the sign-in email with the current password", async () => {
    const next = `moved-${crypto.randomUUID()}@nexxus.test`;
    expect((await request(app).post("/api/v1/auth/change-email").set(auth()).send({ currentPassword: "nope-nope-nope", email: next })).status).toBe(400);
    const res = await request(app).post("/api/v1/auth/change-email").set(auth()).send({ currentPassword: password, email: next.toUpperCase() });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(next);
    expect((await login(next, password)).status).toBe(200);
    expect((await login(email, password)).status).toBe(401);
  });
});
