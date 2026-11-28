import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, conflict, notFound } from "../../utils/errors.js";
import { publishEvent } from "../../sockets/events.js";
import { getProvider } from "../../ai/providers/registry.js";
import { snapshot } from "../office/office.service.js";
import { generateOptions, parseIntent, type Option } from "./planner.js";

export const interiorRouter = Router();
const idParam = z.object({ id: z.string().min(1).max(64) });

const createBody = z.object({ officeId: z.string(), roomId: z.string(), prompt: z.string().trim().min(3).max(2000) });

/**
 * Creates renovation options for one room (nothing is applied). Generation is deterministic and
 * fast; when an AI provider is configured, the Interior Designer additionally receives a queued
 * task to review and explain the options (real AI work, never simulated here).
 */
interiorRouter.post("/proposals", validate({ body: createBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const b = req.body as z.infer<typeof createBody>;
  const room = await prisma.room.findFirst({ where: { id: b.roomId, floor: { officeId: b.officeId, office: { companyId: cid } } }, include: { floor: true } });
  if (!room) throw badRequest("Unknown room");
  const assets = new Map((await prisma.furnitureAsset.findMany({ where: { aliasOf: null } })).map((a) => [a.id, a]));
  const intent = parseIntent(b.prompt, room.kind);
  const options: Option[] = generateOptions(room, intent, assets);
  const latest = await prisma.officeLayoutVersion.findFirst({ where: { officeId: b.officeId }, orderBy: { version: "desc" }, select: { version: true } });
  const ai = getProvider().configured();
  const proposal = await prisma.interiorDesignProposal.create({
    data: {
      officeId: b.officeId, floorId: room.floorId, roomId: room.id, prompt: b.prompt, createdById: sub, baseVersion: latest?.version ?? 0,
      proposal: { planner: "rule-based", intent, options, ai: ai ? "explanation-queued" : "BLOCKED: no AI provider configured" } as unknown as Prisma.InputJsonValue,
    },
  });
  if (ai) {
    const designer = await prisma.employee.findFirst({ where: { companyId: cid, isActive: true, role: { key: "interior-designer" } } });
    if (designer) {
      const { startTask } = await import("../tasks/tasks.service.js");
      const t = await prisma.task.create({
        data: {
          companyId: cid, createdById: sub, assigneeId: designer.id, kind: "general",
          title: `Explain renovation options for ${room.name}`,
          description: `Request: ${b.prompt}\n\nRoom: ${room.name} (${room.width}×${room.depth} m)\n\nOptions (JSON):\n${JSON.stringify(options.map((o) => ({ title: o.title, summary: o.summary, seats: o.seats, issues: o.validation.issues })), null, 1)}\n\nCompare the options, recommend one and explain trade-offs. Do not invent furniture.`,
        },
      });
      await startTask(cid, t.id).catch(() => undefined);
    }
  }
  res.status(201).json(proposal);
});

interiorRouter.get("/proposals", validate({ query: z.object({ officeId: z.string().optional() }) }), async (req, res) => {
  const { cid } = authOf(req);
  const q = res.locals.query as { officeId?: string };
  const items = await prisma.interiorDesignProposal.findMany({ where: { office: { companyId: cid }, officeId: q.officeId }, orderBy: { createdAt: "desc" }, take: 30 });
  res.json({ items });
});

async function owned(cid: string, id: string) {
  const p = await prisma.interiorDesignProposal.findFirst({ where: { id, office: { companyId: cid } } });
  if (!p) throw notFound("Proposal");
  return p;
}

interiorRouter.get("/proposals/:id", validate({ params: idParam }), async (req, res) => {
  res.json(await owned(authOf(req).cid, String(req.params.id)));
});

const approveBody = z.object({ optionIndex: z.number().int().min(0).max(5), force: z.boolean().default(false) });
/** Applies the chosen option to the room: replaces the room's furniture and writes a new layout version. */
interiorRouter.post("/proposals/:id/approve", validate({ params: idParam, body: approveBody }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const p = await owned(cid, String(req.params.id));
  if (p.status !== "PENDING") throw conflict(`Proposal already ${p.status.toLowerCase()}`);
  const b = req.body as z.infer<typeof approveBody>;
  const option = (p.proposal as unknown as { options: Option[] }).options[b.optionIndex];
  if (!option) throw badRequest("Unknown option");
  if (!option.validation.ok && !b.force) throw badRequest("Option has validation issues; pass force=true to apply anyway", option.validation.issues);
  const version = await prisma.$transaction(async (tx) => {
    const latest = await tx.officeLayoutVersion.findFirst({ where: { officeId: p.officeId }, orderBy: { version: "desc" }, select: { version: true } });
    if ((latest?.version ?? 0) !== (p.baseVersion ?? 0)) throw conflict("The layout changed since this proposal was generated — create a new proposal");
    await tx.officeObject.deleteMany({ where: { roomId: p.roomId!, floorId: p.floorId! } });
    await tx.officeObject.createMany({ data: option.objects.map((o) => ({ floorId: p.floorId!, roomId: p.roomId, assetId: o.assetId, x: o.x, y: o.y, z: o.z, rotationY: o.rotationY, materials: (o.materials ?? {}) as Prisma.InputJsonValue, meta: { proposal: p.id } })) });
    const v = await snapshot(tx, p.officeId, `Interior design: ${option.title}`, sub);
    await tx.interiorDesignProposal.update({ where: { id: p.id }, data: { status: "APPROVED", selectedIndex: b.optionIndex, appliedVersion: v, decidedAt: new Date() } });
    return v;
  });
  await prisma.auditLog.create({ data: { userId: sub, action: "interior.approve", target: p.id, data: { option: b.optionIndex, version } } });
  await publishEvent(cid, "office:layout-updated", { officeId: p.officeId, version });
  res.json({ applied: true, version });
});

interiorRouter.post("/proposals/:id/reject", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const p = await owned(cid, String(req.params.id));
  if (p.status !== "PENDING") throw conflict(`Proposal already ${p.status.toLowerCase()}`);
  await prisma.interiorDesignProposal.update({ where: { id: p.id }, data: { status: "REJECTED", decidedAt: new Date() } });
  await prisma.auditLog.create({ data: { userId: sub, action: "interior.reject", target: p.id } });
  res.json({ rejected: true });
});
