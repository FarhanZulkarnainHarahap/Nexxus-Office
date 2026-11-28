/**
 * Public viewer (no login): read-only view of ONE showcase company's default office and its people.
 * Enabled only when PUBLIC_VIEW_COMPANY_ID is set. Returns no task titles, instructions, personality,
 * files, chats, commands or settings — only what the 3D office needs to render.
 */
import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { env } from "../../config/env.js";
import { notFound } from "../../utils/errors.js";
import { loadLayout } from "../office/office.service.js";

export const publicRouter = Router();

async function showcase() {
  if (!env.PUBLIC_VIEW_COMPANY_ID) throw notFound("Public view");
  const c = await prisma.company.findUnique({ where: { id: env.PUBLIC_VIEW_COMPANY_ID }, select: { id: true, name: true, defaultOfficeId: true } });
  if (!c?.defaultOfficeId) throw notFound("Public view");
  return c;
}

publicRouter.get("/office", async (_req, res) => {
  const c = await showcase();
  const o = await prisma.office.findUniqueOrThrow({ where: { id: c.defaultOfficeId! }, include: { floors: { select: { id: true, level: true, name: true }, orderBy: { level: "asc" } } } });
  res.json({ company: { name: c.name }, items: [{ id: o.id, name: o.name, location: o.location, floors: o.floors, isDefault: true }] });
});

publicRouter.get("/office/layout", async (_req, res) => {
  const c = await showcase();
  res.json(await loadLayout(c.defaultOfficeId!));
});

publicRouter.get("/furniture", async (_req, res) => {
  await showcase();
  res.json({ items: await prisma.furnitureAsset.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }) });
});

publicRouter.get("/employees", async (_req, res) => {
  const c = await showcase();
  const rows = await prisma.employee.findMany({
    where: { companyId: c.id, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, accentColor: true, avatarUrl: true, modelUrl: true, workstationId: true, role: { select: { id: true, key: true, title: true } }, skills: { select: { name: true, level: true } }, state: true },
  });
  // currentTaskId is replaced by a boolean-ish marker: viewers see THAT someone works, never on what
  res.json({ items: rows.map((e) => ({ ...e, personality: "", currentTask: null, state: e.state ? { ...e.state, currentTaskId: e.state.currentTaskId ? "hidden" : null } : null })) });
});
