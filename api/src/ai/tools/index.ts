/**
 * Real tools for AI employees. Every tool is deterministic Node code operating on authorized
 * inputs (files attached to the task/project, the office layout) and producing real files.
 *
 * Security model:
 *   - per-role allow-list (ROLE_TOOLS); unknown tools are rejected,
 *   - no shell, no network, no host filesystem: inputs come from storage by FileObject id,
 *     outputs go through storeFile() with generated keys,
 *   - ZIP entries are sanitized (no absolute paths / "..") and size-capped,
 *   - file content handed to models is wrapped as DATA (prompt-injection guard in prompts).
 */
import path from "node:path";
import ExcelJS from "exceljs";
import { parse as parseCsv } from "csv-parse/sync";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import mammoth from "mammoth";
import JSZip from "jszip";
import { prisma } from "../../lib/prisma.js";
import { getObject, storeFile } from "../../storage/index.js";

export type ToolName = "files.list" | "docs.extract" | "data.profile" | "data.clean" | "code.inspect" | "code.package" | "design.wireframe" | "layout.analyze" | "report.write";

export const ROLE_TOOLS: Record<string, ToolName[]> = {
  ceo: ["files.list", "docs.extract", "report.write"],
  "project-manager": ["files.list", "docs.extract", "report.write"],
  programmer: ["files.list", "docs.extract", "code.inspect", "code.package", "report.write"],
  designer: ["files.list", "docs.extract", "design.wireframe", "report.write"],
  "data-entry": ["files.list", "docs.extract", "data.profile", "data.clean", "report.write"],
  researcher: ["files.list", "docs.extract", "report.write"],
  qa: ["files.list", "docs.extract", "code.inspect", "report.write"],
  "interior-designer": ["files.list", "layout.analyze", "report.write"],
  admin: ["files.list", "docs.extract", "data.profile", "data.clean", "report.write"],
};

export class ToolError extends Error {}

export function assertTool(roleKey: string, tool: ToolName) {
  if (!ROLE_TOOLS[roleKey]?.includes(tool)) throw new ToolError(`Tool ${tool} is not permitted for role ${roleKey}`);
}

export type Ctx = { companyId: string; taskId: string; projectId: string | null; employeeId: string; roleKey: string; log: (msg: string, data?: object) => Promise<unknown> };

/** Files the task may read: attached to the task, its project, or produced by its prerequisite tasks. */
export async function inputFiles(ctx: Ctx) {
  assertTool(ctx.roleKey, "files.list");
  const deps = await prisma.taskDependency.findMany({ where: { taskId: ctx.taskId }, select: { dependsOnId: true } });
  return prisma.fileObject.findMany({
    where: {
      companyId: ctx.companyId,
      OR: [{ taskId: ctx.taskId }, ...(ctx.projectId ? [{ projectId: ctx.projectId, kind: "upload" }] : []), ...(deps.length ? [{ taskId: { in: deps.map((d) => d.dependsOnId) } }] : [])],
    },
    orderBy: { createdAt: "asc" },
    take: 30,
  });
}

type FileRow = Awaited<ReturnType<typeof inputFiles>>[number];

export async function extractText(ctx: Ctx, f: FileRow, limit = 60_000): Promise<string> {
  assertTool(ctx.roleKey, "docs.extract");
  const buf = await getObject(f.storageKey);
  const ext = path.extname(f.name).toLowerCase();
  let text = "";
  if (ext === ".pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    text = (await pdfText(pdf, { mergePages: true })).text as unknown as string;
  } else if (ext === ".docx") text = (await mammoth.extractRawText({ buffer: buf })).value;
  else if (ext === ".xlsx") text = (await readTable(buf, ext)).rows.slice(0, 200).map((r) => r.join(" | ")).join("\n");
  else if (/\.(txt|md|csv|json|ts|tsx|js|html|css|svg)$/.test(ext)) text = buf.toString("utf8");
  else return `[${f.name}: binary file, ${f.sizeBytes} bytes — not text-extractable]`;
  await ctx.log(`docs.extract: ${f.name} (${text.length} chars)`);
  return text.slice(0, limit);
}

async function readTable(buf: Buffer, ext: string): Promise<{ header: string[]; rows: string[][] }> {
  if (ext === ".csv") {
    const recs = parseCsv(buf, { relax_column_count: true, skip_empty_lines: true, bom: true }) as string[][];
    return { header: recs[0] ?? [], rows: recs.slice(1) };
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  const all: string[][] = [];
  ws?.eachRow({ includeEmpty: false }, (row) => all.push((row.values as unknown[]).slice(1).map((v) => (v == null ? "" : typeof v === "object" && v && "text" in v ? String((v as { text: unknown }).text) : String(v)))));
  return { header: all[0] ?? [], rows: all.slice(1) };
}

export type Profile = { file: string; rows: number; columns: { name: string; empty: number; distinct: number; sample: string[]; numeric: number; email: number; date: number }[]; duplicateRows: number };

export async function profileTable(ctx: Ctx, f: FileRow): Promise<{ profile: Profile; header: string[]; rows: string[][] }> {
  assertTool(ctx.roleKey, "data.profile");
  const { header, rows } = await readTable(await getObject(f.storageKey), path.extname(f.name).toLowerCase());
  const seen = new Set<string>();
  let dup = 0;
  for (const r of rows) {
    const k = r.map((v) => v.trim().toLowerCase()).join("\u0001");
    if (seen.has(k)) dup++;
    else seen.add(k);
  }
  const columns = header.map((name, i) => {
    const vals = rows.map((r) => (r[i] ?? "").trim());
    return {
      name, empty: vals.filter((v) => !v).length, distinct: new Set(vals).size, sample: [...new Set(vals.filter(Boolean))].slice(0, 5),
      numeric: vals.filter((v) => v && !isNaN(Number(v.replace(/[,\s]/g, "")))).length,
      email: vals.filter((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)).length,
      date: vals.filter((v) => v && !isNaN(Date.parse(v))).length,
    };
  });
  const profile = { file: f.name, rows: rows.length, columns, duplicateRows: dup };
  await ctx.log(`data.profile: ${f.name} — ${rows.length} rows, ${header.length} columns, ${dup} duplicate rows`);
  return { profile, header, rows };
}

export type CleanSpec = {
  renameColumns?: Record<string, string>;
  trimWhitespace?: boolean;
  dedupeKeys?: string[];
  dropEmptyRows?: boolean;
  normalize?: { column: string; as: "lowercase" | "uppercase" | "titlecase" | "number" | "date" | "email" }[];
  required?: string[];
};

/** Applies a cleaning spec and writes real XLSX + CSV deliverables plus a validation report. */
export async function cleanTable(ctx: Ctx, f: FileRow, header: string[], rows: string[][], spec: CleanSpec) {
  assertTool(ctx.roleKey, "data.clean");
  let data = rows.map((r) => header.map((_, i) => (spec.trimWhitespace === false ? (r[i] ?? "") : (r[i] ?? "").trim().replace(/\s+/g, " "))));
  const issues: { row: number; column: string; problem: string }[] = [];
  const col = (n: string) => header.indexOf(n);
  for (const n of spec.normalize ?? []) {
    const i = col(n.column);
    if (i < 0) continue;
    data.forEach((r, ri) => {
      const v = r[i] ?? "";
      if (!v) return;
      if (n.as === "lowercase") r[i] = v.toLowerCase();
      else if (n.as === "uppercase") r[i] = v.toUpperCase();
      else if (n.as === "titlecase") r[i] = v.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      else if (n.as === "number") {
        const num = Number(v.replace(/[,\s]/g, ""));
        if (isNaN(num)) issues.push({ row: ri + 2, column: n.column, problem: `not a number: "${v}"` });
        else r[i] = String(num);
      } else if (n.as === "date") {
        const d = Date.parse(v);
        if (isNaN(d)) issues.push({ row: ri + 2, column: n.column, problem: `not a date: "${v}"` });
        else r[i] = new Date(d).toISOString().slice(0, 10);
      } else if (n.as === "email") {
        r[i] = v.toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r[i]!)) issues.push({ row: ri + 2, column: n.column, problem: `invalid email: "${v}"` });
      }
    });
  }
  if (spec.dropEmptyRows !== false) data = data.filter((r) => r.some((v) => v));
  for (const req of spec.required ?? []) {
    const i = col(req);
    if (i >= 0) data.forEach((r, ri) => !r[i] && issues.push({ row: ri + 2, column: req, problem: "required value missing" }));
  }
  const before = data.length;
  const keys = (spec.dedupeKeys?.length ? spec.dedupeKeys : header).map(col).filter((i) => i >= 0);
  const seen = new Set<string>();
  data = data.filter((r) => {
    const k = keys.map((i) => (r[i] ?? "").toLowerCase()).join("\u0001");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const outHeader = header.map((h) => spec.renameColumns?.[h] ?? h);
  const base = path.basename(f.name, path.extname(f.name));

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Cleaned");
  ws.addRow(outHeader).font = { bold: true };
  data.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => (c.width = 18));
  const iw = wb.addWorksheet("Validation");
  iw.addRow(["Row", "Column", "Problem"]).font = { bold: true };
  issues.forEach((i) => iw.addRow([i.row, i.column, i.problem]));
  const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
  const csv = Buffer.from(stringifyCsv([outHeader, ...data]));
  const out = [
    await storeFile({ companyId: ctx.companyId, name: `${base}-cleaned.xlsx`, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data: xlsx, kind: "deliverable", employeeId: ctx.employeeId, projectId: ctx.projectId, taskId: ctx.taskId }),
    await storeFile({ companyId: ctx.companyId, name: `${base}-cleaned.csv`, mimeType: "text/csv", data: csv, kind: "deliverable", employeeId: ctx.employeeId, projectId: ctx.projectId, taskId: ctx.taskId }),
  ];
  await ctx.log(`data.clean: ${rows.length} → ${data.length} rows (${before - data.length} duplicates removed, ${issues.length} validation issues)`);
  return { files: out, stats: { inputRows: rows.length, outputRows: data.length, duplicatesRemoved: before - data.length, issues: issues.length }, issues: issues.slice(0, 50) };
}

const MAX_ZIP_FILES = 400, MAX_ZIP_TEXT = 400_000;
const safeEntry = (p: string) => !p.startsWith("/") && !p.split(/[\\/]/).includes("..") && !/^[a-zA-Z]:/.test(p);

/**
 * Reads at most `maxBytes` of a ZIP entry by streaming the decompressor and stopping early, so a
 * highly compressed entry (zip bomb) is never inflated in full. Declared sizes are not trusted.
 */
export function readZipEntryCapped(entry: JSZip.JSZipObject, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0, done = false;
    const stream = entry.nodeStream("nodebuffer");
    const finish = () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8"));
    };
    stream.on("data", (chunk: Buffer) => {
      if (done) return;
      chunks.push(chunk);
      size += chunk.length;
      if (size >= maxBytes) {
        stream.pause(); // stop pulling from the inflater; the rest is never decompressed
        stream.removeAllListeners("data");
        finish();
      }
    });
    stream.on("error", (err: Error) => {
      if (!done) {
        done = true;
        reject(err);
      }
    });
    stream.on("end", finish);
  });
}

/** Lists a ZIP'd repository and reads its text files (never executes anything). */
export async function inspectRepo(ctx: Ctx, f: FileRow) {
  assertTool(ctx.roleKey, "code.inspect");
  const zip = await JSZip.loadAsync(await getObject(f.storageKey));
  const entries = Object.values(zip.files).filter((e) => !e.dir && safeEntry(e.name) && !/node_modules|\.git\//.test(e.name)).slice(0, MAX_ZIP_FILES);
  let budget = MAX_ZIP_TEXT;
  const files: { path: string; content: string }[] = [];
  for (const e of entries) {
    if (!/\.(ts|tsx|js|jsx|json|md|css|html|py|go|rs|java|yml|yaml|toml|sql|prisma)$/.test(e.name) || budget <= 0) continue;
    const content = await readZipEntryCapped(e, Math.min(20_000, budget));
    budget -= content.length;
    files.push({ path: e.name, content });
  }
  await ctx.log(`code.inspect: ${f.name} — ${entries.length} files, ${files.length} text files read`);
  return { tree: entries.map((e) => e.name), files };
}

/** Packages generated source files into a ZIP deliverable (paths sanitized). */
export async function packageCode(ctx: Ctx, name: string, files: { path: string; content: string }[]) {
  assertTool(ctx.roleKey, "code.package");
  const zip = new JSZip();
  let n = 0;
  for (const f of files) {
    const p = f.path.replace(/\\/g, "/").replace(/^\.\//, "");
    if (!safeEntry(p) || p.length > 200) continue;
    zip.file(p, f.content);
    n++;
  }
  const data = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const row = await storeFile({ companyId: ctx.companyId, name: `${name}.zip`, mimeType: "application/zip", data, kind: "deliverable", employeeId: ctx.employeeId, projectId: ctx.projectId, taskId: ctx.taskId });
  await ctx.log(`code.package: ${n} files → ${row.name} (${data.length} bytes)`);
  return row;
}

export type WireframeSpec = { title: string; width?: number; height?: number; blocks: { label: string; x: number; y: number; w: number; h: number; kind?: "header" | "nav" | "content" | "card" | "button" | "image" | "footer" }[] };

/** Renders a wireframe (from a structured spec) to a real SVG deliverable. */
export async function renderWireframe(ctx: Ctx, spec: WireframeSpec) {
  assertTool(ctx.roleKey, "design.wireframe");
  const W = spec.width ?? 1440, H = spec.height ?? 1024;
  const fill: Record<string, string> = { header: "#2b2342", nav: "#211b35", content: "#f5f3ff", card: "#ffffff", button: "#8b5cf6", image: "#e4def5", footer: "#2b2342" };
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
  const blocks = spec.blocks.slice(0, 80).map((b) => {
    const dark = ["header", "nav", "footer", "button"].includes(b.kind ?? "");
    return `<g><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" fill="${fill[b.kind ?? "content"]}" stroke="#a78bfa" stroke-width="2"/>${b.kind === "image" ? `<line x1="${b.x}" y1="${b.y}" x2="${b.x + b.w}" y2="${b.y + b.h}" stroke="#a78bfa"/><line x1="${b.x + b.w}" y1="${b.y}" x2="${b.x}" y2="${b.y + b.h}" stroke="#a78bfa"/>` : ""}<text x="${b.x + 12}" y="${b.y + 26}" font-family="Inter,Arial" font-size="16" fill="${dark ? "#f5f3ff" : "#211b35"}">${esc(b.label)}</text></g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#efecf7"/><text x="24" y="${H - 16}" font-family="Inter,Arial" font-size="14" fill="#6f6887">${esc(spec.title)} — wireframe</text>${blocks.join("")}</svg>`;
  const row = await storeFile({ companyId: ctx.companyId, name: `${spec.title.replace(/\W+/g, "-").toLowerCase().slice(0, 60) || "wireframe"}.svg`, mimeType: "image/svg+xml", data: Buffer.from(svg), kind: "deliverable", employeeId: ctx.employeeId, projectId: ctx.projectId, taskId: ctx.taskId });
  await ctx.log(`design.wireframe: ${spec.blocks.length} blocks → ${row.name}`);
  return row;
}

/** Summarizes the company's default office layout (rooms, sizes, furniture counts). */
export async function analyzeLayout(ctx: Ctx) {
  assertTool(ctx.roleKey, "layout.analyze");
  const c = await prisma.company.findUnique({ where: { id: ctx.companyId } });
  const office = c?.defaultOfficeId ? await prisma.office.findUnique({ where: { id: c.defaultOfficeId }, include: { floors: { include: { rooms: true, objects: true } } } }) : null;
  if (!office) return { office: null, floors: [] };
  const floors = office.floors.map((f) => ({
    level: f.level,
    rooms: f.rooms.map((r) => {
      const objs = f.objects.filter((o) => o.roomId === r.id);
      const counts: Record<string, number> = {};
      for (const o of objs) counts[o.assetId] = (counts[o.assetId] ?? 0) + 1;
      return { id: r.id, name: r.name, kind: r.kind, size: `${r.width}×${r.depth} m`, area: r.width * r.depth, floorMaterial: r.floorMaterial, furniture: counts };
    }),
  }));
  await ctx.log(`layout.analyze: ${office.name}, ${floors.length} floors`);
  return { office: office.name, floors };
}

/** Writes a Markdown deliverable file. */
export async function writeReport(ctx: Ctx, name: string, markdown: string) {
  assertTool(ctx.roleKey, "report.write");
  return storeFile({ companyId: ctx.companyId, name: name.endsWith(".md") ? name : `${name}.md`, mimeType: "text/markdown", data: Buffer.from(markdown), kind: "deliverable", employeeId: ctx.employeeId, projectId: ctx.projectId, taskId: ctx.taskId });
}
