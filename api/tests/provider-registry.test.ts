import "./setup-env.js";
import { afterAll, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { getProvider, getEmployeeProvider, recordCompanyProbe, companyModelCatalog } from "../src/ai/providers/registry.js";

let companyId: string | undefined;
afterAll(async () => {
  if (companyId) await prisma.company.delete({ where: { id: companyId } });
  await prisma.$disconnect();
});
it("resolves database provider IDs only inside their company and honors disabled providers", async () => {
  companyId = (await prisma.company.create({ data: { name: "Provider registry test" } })).id;
  const row = await prisma.aIProvider.create({ data: { companyId, key: "primary", name: "Test gateway" } });
  expect((await getEmployeeProvider(companyId, row.id)).id).toBe("primary");
  expect((await getEmployeeProvider("foreign-company", row.id)).configured()).toBe(false);
  // Synthetic verification fixture is scoped to this test company; no live provider assertion.
  await recordCompanyProbe(companyId, "primary", "test-only-model", { checkedAt: new Date().toISOString(), chat: { ok: true }, streaming: true, jsonMode: false, toolCalling: false, usageReporting: false });
  const catalog = await companyModelCatalog(companyId);
  expect(catalog).toHaveLength(1);
  expect(catalog[0]).toMatchObject({ model: "test-only-model", status: "verified", estimatedCost: null });
  expect(JSON.stringify(catalog)).not.toContain("fingerprint");
  expect(await companyModelCatalog("foreign-company")).toEqual([]);
  const model = await prisma.aIModel.findFirstOrThrow({ where: { providerId: row.id } });
  await prisma.aIModel.update({ where: { id: model.id }, data: { verification: { fingerprint: "obsolete-config", probe: catalog[0]!.verification } } });
  expect((await companyModelCatalog(companyId))[0]?.status).toBe("unverified");
  await prisma.aIProvider.update({ where: { id: row.id }, data: { enabled: false } });
  expect((await getEmployeeProvider(companyId, row.id)).configured()).toBe(false);
  expect((await getEmployeeProvider(companyId, null)).configured()).toBe(false);
  await prisma.aIProvider.update({ where: { id: row.id }, data: { enabled: true, baseUrl: "https://unconfigured.invalid/v1" } });
  expect((await getEmployeeProvider(companyId, row.id)).configured()).toBe(false);
  await prisma.aIProvider.update({ where: { id: row.id }, data: { baseUrl: null, apiKeyEnv: "UNCONFIGURED_PROVIDER_KEY" } });
  expect((await getEmployeeProvider(companyId, row.id)).configured()).toBe(false);
  const missing = getProvider("nonexistent-runtime-key");
  expect(missing.configured()).toBe(false);
  await expect(missing.chat({ messages: [] })).rejects.toMatchObject({ code: "not_configured" });
});
