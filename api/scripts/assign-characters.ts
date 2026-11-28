/**
 * Assigns each existing employee its default character model and portrait (master prompt §7–8),
 * keyed by employee id via the role → model mapping in web/public/models/characters/characters.json.
 *
 *   npm run characters:assign            # only employees without a model/avatar yet
 *   npm run characters:assign -- --force # re-apply the defaults to every employee
 *
 * Idempotent; never deletes or renames employees.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../src/lib/prisma.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST = path.resolve(HERE, "../../web/public/models/characters/characters.json");
const AVATARS = path.resolve(HERE, "../../web/public/avatars");

type Manifest = { roles: Record<string, { model?: string; modelId?: string }> };
const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8")) as Manifest;
const force = process.argv.includes("--force");

const employees = await prisma.employee.findMany({ include: { role: true }, orderBy: { createdAt: "asc" } });
let updated = 0;
for (const e of employees) {
  const slot = manifest.roles[e.role.key];
  if (!slot?.modelId || !slot.model) {
    console.log(`- ${e.id} ${e.name} (${e.role.key}): no character mapped, skipped`);
    continue;
  }
  const avatar = fs.existsSync(path.join(AVATARS, `${slot.modelId}.webp`)) ? `/avatars/${slot.modelId}.webp` : null;
  const data: { modelUrl?: string; avatarUrl?: string } = {};
  if (force || !e.modelUrl) data.modelUrl = slot.model;
  if (avatar && (force || !e.avatarUrl)) data.avatarUrl = avatar;
  if (!Object.keys(data).length) continue;
  await prisma.employee.update({ where: { id: e.id }, data });
  updated++;
  console.log(`✓ ${e.id} ${e.name.padEnd(14)} ${e.role.key.padEnd(18)} → ${slot.modelId}${avatar ? " + portrait" : ""}`);
}
console.log(`${updated} employee(s) updated`);
await prisma.$disconnect();
