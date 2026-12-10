import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authOf } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { checkFile, deleteObject, getObject, MAX_BYTES, storeFile } from "../../storage/index.js";

export const filesRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 10 } });

const listQuery = z.object({
  q: z.string().max(100).optional(),
  kind: z.enum(["upload", "deliverable"]).optional(),
  projectId: z.string().optional(),
  taskId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

filesRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { cid } = authOf(req);
  const q = res.locals.query as z.infer<typeof listQuery>;
  const where = { companyId: cid, kind: q.kind, projectId: q.projectId, taskId: q.taskId, name: q.q ? { contains: q.q, mode: "insensitive" as const } : undefined };
  const [items, total] = await Promise.all([
    prisma.fileObject.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { task: { select: { id: true, title: true } } } }),
    prisma.fileObject.count({ where }),
  ]);
  res.json({ items: items.map(({ storageKey: _k, ...f }) => f), total, page: q.page, pageSize: q.pageSize });
});

const uploadBody = z.object({ projectId: z.string().optional(), taskId: z.string().optional() });

filesRouter.post("/", upload.array("files", 10), async (req, res) => {
  const { cid, sub } = authOf(req);
  const b = uploadBody.parse(req.body ?? {});
  if (b.projectId && !(await prisma.project.count({ where: { id: b.projectId, companyId: cid } }))) throw badRequest("Unknown project");
  if (b.taskId && !(await prisma.task.count({ where: { id: b.taskId, companyId: cid } }))) throw badRequest("Unknown task");
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest("No files uploaded (field name: files)");
  const problems = files.map((f) => checkFile(f.originalname, f.mimetype, f.buffer)).filter(Boolean);
  if (problems.length) throw badRequest("Upload rejected", problems);
  const saved = [];
  for (const f of files) {
    const row = await storeFile({ companyId: cid, name: f.originalname, mimeType: f.mimetype, data: f.buffer, kind: "upload", uploadedById: sub, projectId: b.projectId, taskId: b.taskId });
    saved.push(row);
  }
  await prisma.auditLog.create({ data: { userId: sub, action: "file.upload", data: { ids: saved.map((s) => s.id) } } });
  res.status(201).json({ items: saved.map(({ storageKey: _k, ...f }) => f) });
});

const idParam = z.object({ id: z.string().min(1).max(64) });

async function owned(cid: string, id: string) {
  const f = await prisma.fileObject.findFirst({ where: { id, companyId: cid } });
  if (!f) throw notFound("File");
  return f;
}

/** Authorized download (bearer token required; company-scoped). */
filesRouter.get("/:id/download", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const f = await owned(cid, String(req.params.id));
  const data = await getObject(f.storageKey);
  await prisma.auditLog.create({ data: { userId: sub, action: "file.download", target: f.id } });
  res.setHeader("Content-Type", f.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(data);
});

/** Authorized inline bytes for sandboxed browser previews. */
filesRouter.get("/:id/content", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  const f = await owned(cid, String(req.params.id));
  res.setHeader("Content-Type", f.mimeType);
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  res.send(await getObject(f.storageKey));
});

/** Inline text preview for small text-like files (never executes content). */
filesRouter.get("/:id/preview", validate({ params: idParam }), async (req, res) => {
  const { cid } = authOf(req);
  const f = await owned(cid, String(req.params.id));
  if (!/^(text\/|application\/json)/.test(f.mimeType) || f.sizeBytes > 512 * 1024) return void res.json({ previewable: false });
  res.json({ previewable: true, text: (await getObject(f.storageKey)).toString("utf8").slice(0, 200_000) });
});

filesRouter.delete("/:id", validate({ params: idParam }), async (req, res) => {
  const { cid, sub } = authOf(req);
  const f = await owned(cid, String(req.params.id));
  await prisma.fileObject.delete({ where: { id: f.id } });
  await deleteObject(f.storageKey);
  await prisma.auditLog.create({ data: { userId: sub, action: "file.delete", target: f.id } });
  res.status(204).end();
});
