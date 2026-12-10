import "./setup-env.js";
import { afterAll, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { writeReport, capabilityRegistry, type Ctx } from "../src/ai/tools/index.js";
import { deleteObject, getObject, storeFile } from "../src/storage/index.js";

let companyId: string | undefined;
afterAll(async () => {
  if (companyId) {
    for (const file of await prisma.fileObject.findMany({ where: { companyId } })) await deleteObject(file.storageKey);
    await prisma.fileObject.deleteMany({ where: { companyId } });
    await prisma.company.delete({ where: { id: companyId } });
  }
  await prisma.$disconnect();
});

it("writes a real artifact and rejects forged tenant, assignment, role and disabled permission contexts", async () => {
  companyId = (await prisma.company.create({ data: { name: "Capability test" } })).id;
  const role = await prisma.employeeRole.create({ data: { companyId, key: "ceo", title: "CEO / Executive Assistant" } });
  const employee = await prisma.employee.create({ data: { companyId, roleId: role.id, name: "Test employee" } });
  const task = await prisma.task.create({ data: { companyId, assigneeId: employee.id, title: "Report test" } });
  const ctx: Ctx = { companyId, employeeId: employee.id, taskId: task.id, projectId: null, roleKey: role.key, log: async () => {} };
  const report = await writeReport(ctx, "actual-report", "# Actual report\nVerified content.");
  const row = await prisma.fileObject.findUniqueOrThrow({ where: { id: report.id } });
  expect((await getObject(row.storageKey)).toString()).toBe("# Actual report\nVerified content.");
  for (const forged of [{ companyId: "other" }, { employeeId: "other" }, { taskId: "other" }, { projectId: "other" }, { roleKey: "admin" }]) {
    await expect(writeReport({ ...ctx, ...forged }, "forbidden", "no")).rejects.toThrow("not authorized");
  }
  await expect(writeReport(ctx, "../escape", "no")).rejects.toMatchObject({ code: "invalid_input" });
  await prisma.employee.update({ where: { id: employee.id }, data: { permissions: { deniedTools: ["report.write"] } } });
  await expect(writeReport(ctx, "disabled", "no")).rejects.toThrow("disabled");
  expect(await prisma.fileObject.count({ where: { companyId } })).toBe(1);
  await prisma.employee.update({ where: { id: employee.id }, data: { permissions: {} } });
  expect(await capabilityRegistry.execute("files.list", ctx, {})).toEqual([report]);
  expect(await capabilityRegistry.execute("docs.extract", ctx, { fileId: report.id })).toContain("Verified content");
  await expect(capabilityRegistry.execute("docs.extract", ctx, { fileId: "foreign" })).rejects.toThrow("not available");

  const source = await storeFile({ companyId, taskId: task.id, employeeId: employee.id, projectId: null, name: "source.csv", mimeType: "text/csv", kind: "upload", data: Buffer.from("name,email\nAda,ada@example.test\nAda,ada@example.test\n") });
  await prisma.employeeRole.update({ where: { id: role.id }, data: { key: "data-entry" } });
  ctx.roleKey = "data-entry";
  expect(await capabilityRegistry.execute("data.profile", ctx, { fileId: source.id })).toMatchObject({ rows: 2, duplicateRows: 1 });
  await expect(capabilityRegistry.execute("data.clean", ctx, { fileId: source.id, spec: { required: ["missing"] } })).rejects.toThrow("unknown source column");
  expect(await capabilityRegistry.execute("data.clean", ctx, { fileId: source.id, spec: { dedupeKeys: ["email"] } })).toMatchObject({ stats: { inputRows: 2, outputRows: 1, duplicatesRemoved: 1 }, files: [{ name: "source-cleaned.xlsx" }, { name: "source-cleaned.csv" }] });

  await prisma.employeeRole.update({ where: { id: role.id }, data: { key: "programmer" } });
  ctx.roleKey = "programmer";
  const zip = await capabilityRegistry.execute("code.package", ctx, { name: "source", files: [{ path: "index.ts", content: "export const answer = 42;" }] }) as { id: string };
  expect(await capabilityRegistry.execute("code.inspect", ctx, { fileId: zip.id })).toEqual({ tree: ["index.ts"], files: [{ path: "index.ts", content: "export const answer = 42;" }] });
  await expect(capabilityRegistry.execute("code.package", ctx, { name: "bad", files: [{ path: "../escape", content: "no" }] })).rejects.toMatchObject({ code: "invalid_input" });

  await prisma.employeeRole.update({ where: { id: role.id }, data: { key: "designer" } });
  ctx.roleKey = "designer";
  const svg = await capabilityRegistry.execute("design.wireframe", ctx, { title: "Wireframe", blocks: [{ label: "<script>", x: 0, y: 0, w: 100, h: 100 }] }) as { id: string };
  const svgFile = await prisma.fileObject.findUniqueOrThrow({ where: { id: svg.id } });
  const svgText = (await getObject(svgFile.storageKey)).toString();
  expect(svgText).toContain("&lt;script&gt;");
  expect(svgText).not.toContain("<script>");
  await prisma.employeeRole.update({ where: { id: role.id }, data: { key: "interior-designer" } });
  ctx.roleKey = "interior-designer";
  expect(await capabilityRegistry.execute("layout.analyze", ctx, {})).toEqual({ office: null, floors: [] });
  expect(capabilityRegistry.list()).toHaveLength(9);
});
