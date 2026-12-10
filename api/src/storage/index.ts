/**
 * File storage abstraction. Local disk in development (STORAGE_LOCAL_DIR); an S3-compatible driver
 * can implement the same interface. Storage keys are always generated server-side
 * (`<companyId>/<yyyy-mm>/<random>`), never derived from user input → no path traversal.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

const ROOT = path.resolve(env.STORAGE_LOCAL_DIR);

function resolveKey(key: string) {
  if (!/^[a-z0-9]+\/\d{4}-\d{2}\/[a-f0-9]{32}$/.test(key)) throw new Error("invalid storage key");
  const p = path.resolve(ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("storage key escapes root");
  return p;
}

export function newKey(companyId: string) {
  const d = new Date();
  return `${companyId}/${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomBytes(16).toString("hex")}`;
}

const DB = env.STORAGE_DRIVER === "db";

export async function putObject(key: string, data: Buffer) {
  if (DB) {
    resolveKey(key); // same key validation as the disk driver
    await prisma.storedObject.create({ data: { key, data: new Uint8Array(data) } });
    return;
  }
  const p = resolveKey(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data, { mode: 0o600 });
}

export async function getObject(key: string) {
  if (DB) {
    resolveKey(key);
    const o = await prisma.storedObject.findUnique({ where: { key } });
    if (!o) throw Object.assign(new Error("object not found"), { code: "ENOENT" });
    return Buffer.from(o.data);
  }
  return fs.readFile(resolveKey(key));
}

export async function deleteObject(key: string) {
  if (DB) {
    await prisma.storedObject.deleteMany({ where: { key } });
    return;
  }
  await fs.rm(resolveKey(key), { force: true });
}

/** Allow-list: extension → accepted MIME types (+ optional magic-byte check). */
export const ALLOWED: Record<string, { mimes: string[]; magic?: number[] }> = {
  ".xlsx": { mimes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], magic: [0x50, 0x4b] },
  ".xls": { mimes: ["application/vnd.ms-excel"] },
  ".csv": { mimes: ["text/csv", "application/vnd.ms-excel", "text/plain"] },
  ".pdf": { mimes: ["application/pdf"], magic: [0x25, 0x50, 0x44, 0x46] },
  ".docx": { mimes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], magic: [0x50, 0x4b] },
  ".pptx": { mimes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"], magic: [0x50, 0x4b] },
  ".png": { mimes: ["image/png"], magic: [0x89, 0x50, 0x4e, 0x47] },
  ".jpg": { mimes: ["image/jpeg"], magic: [0xff, 0xd8] },
  ".jpeg": { mimes: ["image/jpeg"], magic: [0xff, 0xd8] },
  ".webp": { mimes: ["image/webp"] },
  ".zip": { mimes: ["application/zip", "application/x-zip-compressed"], magic: [0x50, 0x4b] },
  ".glb": { mimes: ["model/gltf-binary", "application/octet-stream"], magic: [0x67, 0x6c, 0x54, 0x46] },
  ".fbx": { mimes: ["application/octet-stream", "model/vnd.fbx"] },
  ".blend": { mimes: ["application/octet-stream", "application/x-blender"] },
  ".json": { mimes: ["application/json", "text/plain"] },
  ".md": { mimes: ["text/markdown", "text/plain"] },
  ".txt": { mimes: ["text/plain"] },
  ".ts": { mimes: ["video/mp2t", "text/plain", "application/typescript", "application/octet-stream"] },
  ".tsx": { mimes: ["text/plain", "application/octet-stream"] },
  ".js": { mimes: ["text/javascript", "application/javascript", "text/plain"] },
  ".html": { mimes: ["text/html"] },
  ".css": { mimes: ["text/css"] },
  ".py": { mimes: ["text/x-python", "text/plain", "application/octet-stream"] },
  ".java": { mimes: ["text/x-java-source", "text/plain", "application/octet-stream"] },
  ".go": { mimes: ["text/x-go", "text/plain", "application/octet-stream"] },
  ".rs": { mimes: ["text/plain", "application/octet-stream"] },
  ".svg": { mimes: ["image/svg+xml"] },
  ".fig": { mimes: ["application/octet-stream"] },
};
export const MAX_BYTES = 25 * 1024 * 1024;

export function checkFile(name: string, mime: string, data: Buffer): string | null {
  const ext = path.extname(name).toLowerCase();
  const rule = ALLOWED[ext];
  if (!rule) return `File type ${ext || "(none)"} is not allowed`;
  if (!rule.mimes.includes(mime)) return `MIME type ${mime} does not match ${ext}`;
  if (rule.magic && !rule.magic.every((b, i) => data[i] === b)) return `File content does not look like ${ext}`;
  if (ext === ".webp" && !(data.subarray(0, 4).toString("ascii") === "RIFF" && data.subarray(8, 12).toString("ascii") === "WEBP")) return "File content does not look like .webp";
  if (ext === ".blend" && data.subarray(0, 7).toString("ascii") !== "BLENDER") return "File content does not look like .blend";
  if (ext === ".fbx" && !(data.subarray(0, 18).toString("ascii") === "Kaydara FBX Binary" || data.subarray(0, 64).toString("utf8").includes("FBX"))) return "File content does not look like .fbx";
  if (data.length > MAX_BYTES) return "File too large";
  return null;
}

export const safeName = (name: string) => path.basename(name).replace(/[^\w.\- ()]+/g, "_").slice(0, 160) || "file";

/** Persists bytes + a FileObject row. Used for uploads and for AI-generated deliverables. */
export async function storeFile(input: { companyId: string; name: string; mimeType: string; data: Buffer; kind: "upload" | "deliverable"; uploadedById?: string; employeeId?: string; projectId?: string | null; taskId?: string | null }) {
  const key = newKey(input.companyId);
  await putObject(key, input.data);
  return prisma.fileObject.create({
    data: {
      companyId: input.companyId, name: safeName(input.name), mimeType: input.mimeType, sizeBytes: input.data.length,
      sha256: crypto.createHash("sha256").update(input.data).digest("hex"), storageKey: key, kind: input.kind,
      uploadedById: input.uploadedById, employeeId: input.employeeId, projectId: input.projectId ?? undefined, taskId: input.taskId ?? undefined,
    },
  });
}
