import "./setup-env.js";
import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Express } from "express";

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";
let token = "";
let otherCompanyId = "";
let otherToken = "";
let employeeId = "";

describe("rich chat attachments", () => {
  beforeAll(async () => {
    ({ prisma } = await import("../src/lib/prisma.js"));
    app = (await import("../src/app.js")).createApp();
    const owner = await request(app).post("/api/v1/auth/register").send({ email: `chat-${crypto.randomUUID()}@nexxus.test`, password: "correct-horse-battery", name: "Chat owner", companyName: "Chat Co" });
    token = owner.body.accessToken; companyId = owner.body.user.companyId;
    const other = await request(app).post("/api/v1/auth/register").send({ email: `other-${crypto.randomUUID()}@nexxus.test`, password: "correct-horse-battery", name: "Other owner", companyName: "Other Co" });
    otherToken = other.body.accessToken; otherCompanyId = other.body.user.companyId;
    const role = await prisma.employeeRole.create({ data: { companyId, key: "chat-worker", title: "Chat worker" } });
    employeeId = (await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Chat employee" } })).id;
  });

  afterAll(async () => {
    if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
    if (otherCompanyId) await prisma.company.delete({ where: { id: otherCompanyId } }).catch(() => undefined);
    const { closeQueues } = await import("../src/queues/index.js");
    const { closeEventPublisher } = await import("../src/sockets/events.js");
    await closeQueues(); await closeEventPublisher(); await prisma.$disconnect();
  });

  it("persists real files on private and group messages without exposing storage keys", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const upload = await request(app).post("/api/v1/files").set(auth).attach("files", Buffer.from("real attachment content"), { filename: "requirements.txt", contentType: "text/plain" });
    expect(upload.status).toBe(201);
    const file = upload.body.items[0];
    expect(file.storageKey).toBeUndefined();

    const conversation = await request(app).post("/api/v1/conversations").set(auth).send({ employeeId });
    const sent = await request(app).post(`/api/v1/conversations/${conversation.body.id}/messages`).set(auth).send({ content: "Review this", fileIds: [file.id] });
    expect(sent.status).toBe(202);
    expect(sent.body.attachments[0].file).toMatchObject({ id: file.id, name: "requirements.txt", version: 1 });
    expect(sent.body.attachments[0].file.storageKey).toBeUndefined();

    const groups = await request(app).get("/api/v1/chat/groups").set(auth);
    const group = groups.body[0];
    const groupSent = await request(app).post(`/api/v1/chat/groups/${group.id}/messages`).set(auth).send({ content: "Shared requirement", fileIds: [file.id] });
    expect(groupSent.status).toBe(201);
    const history = await request(app).get(`/api/v1/chat/groups/${group.id}/messages`).set(auth);
    expect(history.body.at(-1).attachments[0].file.id).toBe(file.id);

    const preview = await request(app).get(`/api/v1/files/${file.id}/content`).set(auth);
    expect(preview.status).toBe(200);
    expect(preview.text).toBe("real attachment content");
  });

  it("rejects cross-tenant attachment references and inline access", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const otherAuth = { Authorization: `Bearer ${otherToken}` };
    const file = (await request(app).post("/api/v1/files").set(auth).attach("files", Buffer.from("tenant private"), { filename: "private.md", contentType: "text/markdown" })).body.items[0];
    const otherRole = await prisma.employeeRole.create({ data: { companyId: otherCompanyId, key: "other-chat", title: "Other chat" } });
    const otherEmployee = await prisma.employee.create({ data: { companyId: otherCompanyId, roleId: otherRole.id, name: "Other employee" } });
    const conversation = await request(app).post("/api/v1/conversations").set(otherAuth).send({ employeeId: otherEmployee.id });
    const forged = await request(app).post(`/api/v1/conversations/${conversation.body.id}/messages`).set(otherAuth).send({ content: "steal", fileIds: [file.id] });
    expect(forged.status).toBe(400);
    expect((await request(app).get(`/api/v1/files/${file.id}/content`).set(otherAuth)).status).toBe(404);
  });
});
