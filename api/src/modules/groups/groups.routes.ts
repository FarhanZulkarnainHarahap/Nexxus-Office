/**
 * Group chat (phases 97–99, 110–112). Default company/department groups are created idempotently by
 * `key`. Messages are persisted; command phrases are executed for real (deterministic parser →
 * CommandExecution) and acknowledged by an *automated* Executive Assistant message. Only explicitly
 * @mentioned employees (max 2) produce real AI replies, through the worker — no LLM call per announcement.
 */
import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { publishEvent } from "../../sockets/events.js";
import { enqueueGroupReply } from "../../queues/index.js";
import { runCommand } from "../commands/commands.routes.js";

export const groupsRouter = Router();

/** Default groups: key → name, description, member role keys (null = every employee). */
export const DEFAULT_GROUPS: { key: string; name: string; description: string; kind: string; roles: string[] | null }[] = [
  { key: "company", name: "Nexxus Company Group", description: "Company-wide announcements and commands", kind: "company", roles: null },
  { key: "management", name: "Management Team", description: "Executive Assistant, Project Manager, Administration", kind: "department", roles: ["ceo", "project-manager", "admin"] },
  { key: "development", name: "Development Team", description: "Programmer, QA, UI/UX", kind: "department", roles: ["programmer", "qa", "designer"] },
  { key: "data-entry", name: "Data Entry Team", description: "Data Entry and Administration", kind: "department", roles: ["data-entry", "admin"] },
  { key: "design", name: "Design Team", description: "UI/UX and Interior Design", kind: "department", roles: ["designer", "interior-designer"] },
  { key: "coordination", name: "Project Coordination", description: "Planning and coordination", kind: "department", roles: ["project-manager", "ceo", "researcher"] },
  { key: "general", name: "General Discussion", description: "Everything else", kind: "company", roles: null },
];

export async function ensureDefaultGroups(companyId: string) {
  const existing = new Set((await prisma.chatGroup.findMany({ where: { companyId, key: { not: null } }, select: { key: true } })).map((g) => g.key));
  if (DEFAULT_GROUPS.every((g) => existing.has(g.key))) return;
  const employees = await prisma.employee.findMany({ where: { companyId, isActive: true }, include: { role: true } });
  for (const d of DEFAULT_GROUPS) {
    if (existing.has(d.key)) continue;
    const members = employees.filter((e) => !d.roles || d.roles.includes(e.role.key)).map((e) => ({ employeeId: e.id }));
    // upsert on (companyId, key): restarts / re-seeding never duplicate groups
    await prisma.chatGroup.upsert({ where: { companyId_key: { companyId, key: d.key } }, create: { companyId, key: d.key, name: d.name, description: d.description, kind: d.kind, members: { create: members } }, update: {} });
  }
}

const groupInclude = { members: { include: { employee: { select: { id: true, name: true, avatarUrl: true, accentColor: true, role: { select: { key: true, title: true } } } } } } } satisfies Prisma.ChatGroupInclude;

groupsRouter.get("/", async (req, res) => {
  const { cid } = authOf(req);
  await ensureDefaultGroups(cid);
  const groups = await prisma.chatGroup.findMany({ where: { companyId: cid }, include: { ...groupInclude, messages: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { createdAt: "asc" } });
  res.json(groups.map(({ messages, ...g }) => ({ ...g, lastMessage: messages[0] ?? null })));
});

const groupBody = z.object({ name: z.string().trim().min(1).max(80), description: z.string().trim().max(300).default(""), employeeIds: z.array(z.string().min(1).max(64)).max(50).default([]), kind: z.enum(["custom", "department", "project"]).default("custom"), projectId: z.string().max(64).nullable().optional() });

groupsRouter.post("/", validate({ body: groupBody }), async (req, res) => {
  const { cid } = authOf(req);
  const b = req.body as z.infer<typeof groupBody>;
  const valid = await prisma.employee.findMany({ where: { companyId: cid, id: { in: b.employeeIds } }, select: { id: true } });
  if (valid.length !== new Set(b.employeeIds).size) throw badRequest("Unknown employee");
  const g = await prisma.chatGroup.create({ data: { companyId: cid, name: b.name, description: b.description, kind: b.kind, projectId: b.projectId ?? null, members: { create: valid.map((e) => ({ employeeId: e.id })) } }, include: groupInclude });
  res.status(201).json(g);
});

groupsRouter.patch("/:id", validate({ params: z.object({ id: z.string().max(64) }), body: groupBody.partial() }), async (req, res) => {
  const { cid } = authOf(req);
  const g = await prisma.chatGroup.findFirst({ where: { id: String(req.params.id), companyId: cid } });
  if (!g) throw notFound("Group");
  const b = req.body as Partial<z.infer<typeof groupBody>>;
  if (b.employeeIds) {
    const valid = await prisma.employee.findMany({ where: { companyId: cid, id: { in: b.employeeIds } }, select: { id: true } });
    if (valid.length !== new Set(b.employeeIds).size) throw badRequest("Unknown employee");
    await prisma.$transaction([prisma.chatGroupMember.deleteMany({ where: { groupId: g.id } }), prisma.chatGroupMember.createMany({ data: valid.map((e) => ({ groupId: g.id, employeeId: e.id })) })]);
  }
  res.json(await prisma.chatGroup.update({ where: { id: g.id }, data: { name: b.name, description: b.description }, include: groupInclude }));
});

const msgInclude = { employee: { select: { id: true, name: true, avatarUrl: true, accentColor: true, role: { select: { title: true, key: true } } } }, attachments: { include: { file: { select: { id: true, name: true, mimeType: true, sizeBytes: true, kind: true, version: true, validationStatus: true, employeeId: true, projectId: true, taskId: true, createdAt: true } } } } } satisfies Prisma.GroupMessageInclude;

groupsRouter.get("/:id/messages", validate({ params: z.object({ id: z.string().max(64) }), query: z.object({ before: z.string().datetime().optional(), q: z.string().trim().max(100).optional() }) }), async (req, res) => {
  const { cid } = authOf(req);
  const g = await prisma.chatGroup.findFirst({ where: { id: String(req.params.id), companyId: cid } });
  if (!g) throw notFound("Group");
  const q = req.query as { before?: string; q?: string };
  const items = await prisma.groupMessage.findMany({
    where: { groupId: g.id, ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}), ...(q.q ? { content: { contains: q.q, mode: "insensitive" } } : {}) },
    include: msgInclude,
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  res.json(items.reverse());
});

/** Mentions: @everyone, @<first name / full name>, @<role alias>. */
function mentions(text: string, members: { id: string; name: string; role: { key: string; title: string } }[]) {
  const t = text.toLowerCase();
  const everyone = /@everyone|@semua|@all\b/.test(t);
  const employeeIds = members.filter((m) => t.includes(`@${m.name.toLowerCase().split(" ")[0]}`) || t.includes(`@${m.name.toLowerCase()}`) || t.includes(`@${m.role.key}`)).map((m) => m.id);
  return { everyone, employeeIds };
}

groupsRouter.post("/:id/messages", validate({ params: z.object({ id: z.string().max(64) }), body: z.object({ content: z.string().trim().max(4000).default(""), replyToId: z.string().max(64).nullable().optional(), fileIds: z.array(z.string().min(1).max(64)).max(10).default([]) }).refine(value => value.content.length > 0 || value.fileIds.length > 0, "Message or attachment required") }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const g = await prisma.chatGroup.findFirst({ where: { id: String(req.params.id), companyId: cid }, include: { members: { include: { employee: { include: { role: true } } } } } });
  if (!g) throw notFound("Group");
  const members = g.members.map((m) => m.employee);
  const content = String(req.body.content);
  const fileIds = req.body.fileIds as string[];
  const files = fileIds.length ? await prisma.fileObject.findMany({ where: { id: { in: fileIds }, companyId: cid }, select: { id: true } }) : [];
  if (files.length !== new Set(fileIds).size) throw badRequest("Unknown or unauthorized attachment");
  if (req.body.replyToId && !(await prisma.groupMessage.count({ where: { id: req.body.replyToId, groupId: g.id } }))) throw badRequest("Unknown reply target");
  const m = mentions(content, members);
  const msg = await prisma.groupMessage.create({ data: { groupId: g.id, authorKind: "user", userId: sub, content, mentions: m as Prisma.InputJsonValue, replyToId: req.body.replyToId ?? null, attachments: { create: files.map(file => ({ fileId: file.id })) } }, include: msgInclude });
  await publishEvent(cid, "group:message", msg);

  // 1) deterministic company command? execute it for real; the Executive Assistant acknowledges automatically
  const targetIds = m.employeeIds.length ? m.employeeIds : members.map((e) => e.id);
  const result = await runCommand(cid, sub, { text: content, source: "group-chat", employeeIds: members.map((e) => e.id) });
  if (result.recognized) {
    const cmd = result.command;
    const ea = members.find((e) => e.role.key === "ceo") ?? null;
    const navigating = cmd.employees.filter((r) => r.status === "NAVIGATING").length;
    const blocked = cmd.employees.filter((r) => r.status === "BLOCKED").length;
    const ack = await prisma.groupMessage.create({
      data: { groupId: g.id, authorKind: ea ? "employee" : "system", employeeId: ea?.id ?? null, automated: true, commandId: cmd.id, content: `Command dispatched: ${cmd.action.replace(/_/g, " ")} — ${navigating} on the way${blocked ? `, ${blocked} blocked` : ""}. Live status below.` },
      include: msgInclude,
    });
    await publishEvent(cid, "group:message", ack);
    return void res.status(201).json({ message: msg, command: cmd, acknowledgement: ack });
  }
  // 2) explicit @mentions of up to 2 employees → real AI replies (worker); announcements get none
  const repliers = m.employeeIds.slice(0, 2).filter((id) => targetIds.includes(id));
  for (const employeeId of repliers) await enqueueGroupReply({ groupMessageId: msg.id, groupId: g.id, employeeId, companyId: cid, userId: sub });
  res.status(201).json({ message: msg, repliesQueued: repliers.length });
});

groupsRouter.post("/:id/messages/:mid/pin", validate({ params: z.object({ id: z.string().max(64), mid: z.string().max(64) }) }), async (req, res) => {
  const { cid } = authOf(req);
  const msg = await prisma.groupMessage.findFirst({ where: { id: String(req.params.mid), group: { id: String(req.params.id), companyId: cid } } });
  if (!msg) throw notFound("Message");
  res.json(await prisma.groupMessage.update({ where: { id: msg.id }, data: { pinned: !msg.pinned }, include: msgInclude }));
});
