import "./setup-env.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";

const run = promisify(execFile);
let companyId: string | undefined;

afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } });
  await prisma.$disconnect();
});

it("rerunning the seed preserves existing company, employee identity and custom configuration", async () => {
  const email = `seed-preservation-${randomUUID()}@nexxus.test`;
  const company = await prisma.company.create({ data: { name: "Seed preservation test" } });
  companyId = company.id;
  await prisma.user.create({ data: { companyId, email, name: "Test owner", passwordHash: "not-a-login-hash", role: "OWNER" } });
  const role = await prisma.employeeRole.create({ data: { companyId, key: "ceo", title: "CEO / Executive Assistant", instructions: "Preserve me" } });
  const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Aiko Tanaka", personality: "Custom personality", avatarUrl: "/custom-avatar.png", permissions: { custom: true } } });
  const before = await prisma.employee.findMany({ where: { companyId } });
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await run(process.execPath, ["--import", "tsx", "prisma/seed.ts"], {
      env: { ...process.env, SEED_USER_EMAIL: email, SEED_USER_PASSWORD: "must-never-be-logged" }, timeout: 15_000,
    });
    expect(result.stdout).toContain("Seed skipped");
    expect(result.stdout + result.stderr).not.toContain("must-never-be-logged");
  }
  expect(await prisma.company.findUnique({ where: { id: companyId } })).toEqual(company);
  expect(await prisma.employee.findMany({ where: { companyId } })).toEqual(before);
  expect(await prisma.employee.findUnique({ where: { id: employee.id } })).not.toBeNull();
});
