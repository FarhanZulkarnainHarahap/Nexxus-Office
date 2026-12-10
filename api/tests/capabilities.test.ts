import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CapabilityRegistry, type CapabilityMetadata } from "../src/ai/runtime/capabilities.js";

const metadata: CapabilityMetadata = {
  id: "test.execute", description: "Test adapter", requiredTools: ["test.execute"],
  requiredPermissions: ["test.execute"], supportedModels: [], approvalRequired: false,
  resources: { maxInputBytes: 100 }, validationRequirements: ["Integer output"],
};
const definition = () => ({ metadata: structuredClone(metadata), input: z.object({ value: z.number() }).strict(), output: z.number(), handler: vi.fn(async (_ctx: string, input: { value: number }) => input.value + 1) });

describe("capability registry", () => {
  it("authorizes, validates and executes an actual registered adapter", async () => {
    const authorize = vi.fn(async () => {});
    const registry = new CapabilityRegistry<string>(authorize);
    const run = registry.register(definition());
    expect(await run("employee", { value: 2 })).toBe(3);
    expect(authorize).toHaveBeenCalledWith("employee", ["test.execute"]);
    expect(registry.list()[0]).toMatchObject({ availability: "available", inputSchema: { type: "object" }, outputSchema: { type: "number" } });
  });
  it("rejects duplicates and unknown capabilities", async () => {
    const registry = new CapabilityRegistry<string>(async () => {});
    registry.register(definition());
    expect(() => registry.register(definition())).toThrow("Duplicate");
    await expect(registry.execute("unknown", "employee", {})).rejects.toMatchObject({ code: "unknown" });
  });
  it("rejects invalid and oversized input before any side effect", async () => {
    const registry = new CapabilityRegistry<string>(async () => {});
    const def = definition();
    registry.register(def);
    for (const input of [{ value: "wrong" }, { value: 2, extra: true }, "x".repeat(101), undefined]) {
      await expect(registry.execute(metadata.id, "employee", input)).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect(def.handler).not.toHaveBeenCalled();
  });
  it("does not invoke a handler when authorization fails", async () => {
    const registry = new CapabilityRegistry<string>(async () => { throw new Error("Denied"); });
    const def = definition();
    const run = registry.register(def);
    await expect(run("employee", { value: 1 })).rejects.toThrow("Denied");
    expect(def.handler).not.toHaveBeenCalled();
  });
  it("fails closed for unavailable tools and pending approval", async () => {
    const registry = new CapabilityRegistry<string>(async () => {});
    registry.register({ ...definition(), handler: undefined, unavailableReason: "Provider needs configuration" });
    expect(registry.list()[0]?.availability).toBe("unavailable");
    await expect(registry.execute(metadata.id, "employee", { value: 1 })).rejects.toMatchObject({ code: "unavailable" });
    const def = definition();
    def.metadata.id = "test.approved";
    def.metadata.approvalRequired = true;
    const run = registry.register(def);
    await expect(run("employee", { value: 1 })).rejects.toMatchObject({ code: "approval_required" });
    expect(def.handler).not.toHaveBeenCalled();
  });
  it("rejects invalid outputs rather than reporting success", async () => {
    const registry = new CapabilityRegistry<string>(async () => {});
    registry.register({ ...definition(), output: z.number().positive(), handler: async () => -1 });
    await expect(registry.execute(metadata.id, "employee", { value: 1 })).rejects.toMatchObject({ code: "invalid_output" });
  });
  it("catalog callers cannot mutate registered permissions", async () => {
    const registry = new CapabilityRegistry<string>(async () => {});
    registry.register(definition());
    registry.list()[0]!.requiredPermissions.length = 0;
    expect(registry.list()[0]!.requiredPermissions).toEqual(["test.execute"]);
  });
});
