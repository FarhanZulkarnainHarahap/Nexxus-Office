import "./setup-env.js";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { clarificationForm, formSchema, formTemplate, listFormTemplates, validateFormSubmission } from "../src/ai/runtime/forms.js";

describe("declarative forms", () => {
  it("rejects unknown fields, oversized values and invalid options", () => {
    const schema = formSchema.parse({ id: "bounded", version: 1, title: "Bounded", fields: [
      { id: "name", label: "Name", kind: "text", required: true },
      { id: "format", label: "Format", kind: "select", options: [{ value: "pdf", label: "PDF" }] },
    ] });
    expect(validateFormSubmission(schema, { name: "ok", injected: "no" })).toMatchObject({ ok: false, errors: { injected: "Unknown field" } });
    expect(validateFormSubmission(schema, { name: "x".repeat(10_001) }).ok).toBe(false);
    expect(validateFormSubmission(schema, { name: "ok", format: "exe" }).ok).toBe(false);
  });

  it("builds a bounded non-executable clarification schema", () => {
    const schema = clarificationForm(["What format?", "Which audience?"]);
    expect(schema.fields).toHaveLength(2);
    expect(validateFormSubmission(schema, { answer_1: "PDF", answer_2: "Owner" }).ok).toBe(true);
  });

  it("offers an authorized file or explicit generation path for missing assets", () => {
    const schema = clarificationForm(["Please provide a reference image"]);
    expect(schema.fields.map(field => field.id)).toEqual(expect.arrayContaining(["asset_resolution", "asset_file", "asset_generation_brief"]));
    expect(validateFormSubmission(schema, { answer_1: "Use the brand style", asset_resolution: "generate", asset_generation_brief: "Create a clean studio reference" }).ok).toBe(true);
  });

  it("validates every specialist template and its required domain fields", () => {
    expect(listFormTemplates()).toHaveLength(7);
    expect(formTemplate("product-image").fields.map(field => field.id)).toContain("reference_image");
    expect(formTemplate("website").fields.map(field => field.id)).toContain("deployment_target");
    expect(formTemplate("data-entry").fields.map(field => field.id)).toContain("field_mapping");
  });
});

let app: Express;
let prisma: typeof import("../src/lib/prisma.js").prisma;
let companyId = "";
let token = "";
let userId = "";
let taskId = "";

describe("interaction request API", () => {
  beforeAll(async () => {
    ({ prisma } = await import("../src/lib/prisma.js"));
    app = (await import("../src/app.js")).createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({ email: `forms-${crypto.randomUUID()}@nexxus.test`, password: "correct-horse-battery", name: "Form owner", companyName: "Forms Co" });
    token = registered.body.accessToken; companyId = registered.body.user.companyId; userId = registered.body.user.id;
    const role = await prisma.employeeRole.create({ data: { companyId, key: "form-role", title: "Form role" } });
    const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Form worker" } });
    const task = await prisma.task.create({ data: { companyId, createdById: userId, assigneeId: employee.id, title: "Clarify", status: "WAITING_INPUT" } });
    taskId = task.id;
    const initialExecution = await prisma.taskExecution.create({ data: { taskId, employeeId: employee.id, status: "WAITING_INPUT" } });
    const { ensureOperationGraph, claimNextOperation, waitForOperationInput } = await import("../src/ai/runtime/operation-graph.js");
    await ensureOperationGraph(companyId, taskId, initialExecution.id, [{ key: "agent.run", kind: "agent.run" }]);
    const operation = await claimNextOperation(companyId, taskId, initialExecution.id, "forms-test");
    await waitForOperationInput(companyId, operation!, { questions: ["What format?"] });
    await prisma.interactionRequest.create({ data: { companyId, taskId, employeeId: employee.id, operationId: operation!.id, kind: "clarification", schema: JSON.parse(JSON.stringify(clarificationForm(["What format?"]))) } });
  });
  afterAll(async () => {
    if (companyId) await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
    const { closeQueues } = await import("../src/queues/index.js");
    const { closeEventPublisher } = await import("../src/sockets/events.js");
    await closeQueues(); await closeEventPublisher(); await prisma.$disconnect();
  });

  it("isolates, validates and stores a draft", async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const listed = await request(app).get(`/api/v1/tasks/${taskId}/interactions`).set(headers);
    expect(listed.status).toBe(200);
    const id = listed.body.items[0].id as string;
    const { publishInteractionToChat } = await import("../src/modules/tasks/tasks.service.js");
    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const chatMessage = await publishInteractionToChat(companyId, taskId, userId, task.assigneeId!, id);
    const chat = await request(app).get(`/api/v1/conversations/${chatMessage!.conversationId}/messages`).set(headers);
    expect(chat.status).toBe(200);
    expect(chat.body.items.at(-1)).toMatchObject({ taskId, interaction: { id, status: "PENDING" } });
    const invalid = await request(app).put(`/api/v1/tasks/${taskId}/interactions/${id}/draft`).set(headers).send({ values: { injected: "value" }, version: 1 });
    expect(invalid.status).toBe(400);
    const saved = await request(app).put(`/api/v1/tasks/${taskId}/interactions/${id}/draft`).set(headers).send({ values: { answer_1: "PDF" }, version: 1 });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ id, status: "DRAFT", draft: { answer_1: "PDF" } });
    const submitted = await request(app).post(`/api/v1/tasks/${taskId}/interactions/${id}/submit`).set(headers).send({ values: { answer_1: "PDF" }, version: 1 });
    expect(submitted.status).toBe(200);
    expect(submitted.body.status).toBe("QUEUED");
    expect(await prisma.interactionRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "SUBMITTED", response: { answer_1: "PDF" }, submittedById: userId });
    expect(await prisma.taskExecution.count({ where: { taskId } })).toBe(2);
    expect((await prisma.executionOperation.findUniqueOrThrow({ where: { id: `${taskId}:agent.run` } })).status).toBe("PENDING");
    expect(await prisma.interactionResponseRevision.findUnique({ where: { requestId_version: { requestId: id, version: 1 } } })).toMatchObject({ response: { answer_1: "PDF" }, submittedById: userId });
    const stale = await request(app).post(`/api/v1/tasks/${taskId}/interactions/${id}/submit`).set(headers).send({ values: { answer_1: "DOCX" }, version: 1 });
    expect(stale.status).toBe(409);
  });

  it("returns only tenant-owned selector resources", async () => {
    const project = await prisma.project.create({ data: { companyId, name: "Authorized workspace" } });
    const provider = await prisma.aIProvider.create({ data: { companyId, key: "forms-provider", name: "Authorized integration" } });
    const model = await prisma.aIModel.create({ data: { providerId: provider.id, name: "verified-form-model", verification: { chat: { ok: true } } } });
    const catalog = await request(app).get("/api/v1/ai/resource-catalog").set({ Authorization: `Bearer ${token}` });
    expect(catalog.status).toBe(200);
    expect(catalog.body.workspaces).toContainEqual(expect.objectContaining({ id: project.id }));
    expect(catalog.body.integrations).toContainEqual(expect.objectContaining({ id: provider.id }));
    expect(catalog.body.models).toContainEqual(expect.objectContaining({ id: model.id }));
    expect(JSON.stringify(catalog.body)).not.toContain("apiKeyEnv");
  });
});
