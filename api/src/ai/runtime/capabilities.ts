import { z } from "zod";

export type CapabilityMetadata = {
  id: string;
  description: string;
  requiredTools: string[];
  requiredPermissions: string[];
  supportedModels: string[];
  approvalRequired: boolean;
  resources: { maxInputBytes: number };
  validationRequirements: string[];
};

export class CapabilityError extends Error {
  constructor(public code: "unknown" | "unavailable" | "invalid_input" | "invalid_output" | "approval_required", message: string) {
    super(message);
  }
}

type Entry<C> = {
  metadata: CapabilityMetadata;
  input: z.ZodType;
  output: z.ZodType;
  handler?: (context: C, input: unknown) => Promise<unknown>;
  unavailableReason?: string;
};

/** Trusted server-side registration only. No generated code, shell or client-supplied handlers. */
export class CapabilityRegistry<C> {
  private entries = new Map<string, Entry<C>>();
  constructor(private authorize: (context: C, permissions: readonly string[]) => Promise<void>) {}

  register<I, O>(definition: {
    metadata: CapabilityMetadata;
    input: z.ZodType<I>;
    output: z.ZodType<O>;
  } & ({ handler: (context: C, input: I) => Promise<O>; unavailableReason?: never } | { handler?: never; unavailableReason: string })) {
    const { metadata, input, output } = definition;
    if (!/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)+$/.test(metadata.id)) throw new Error("Invalid capability identifier");
    if (this.entries.has(metadata.id)) throw new Error(`Duplicate capability: ${metadata.id}`);
    if (!Number.isSafeInteger(metadata.resources.maxInputBytes) || metadata.resources.maxInputBytes <= 0) throw new Error("Input byte limit must be positive");
    // Verify schema serialization at registration, not during an API request.
    z.toJSONSchema(input);
    z.toJSONSchema(output);
    this.entries.set(metadata.id, {
      metadata: structuredClone(metadata), input, output,
      handler: definition.handler ? (ctx, args) => definition.handler!(ctx, args as I) : undefined,
      unavailableReason: definition.unavailableReason,
    });
    return async (context: C, args: I): Promise<O> => this.execute(metadata.id, context, args) as Promise<O>;
  }

  list() {
    return [...this.entries.values()].map((entry) => ({
      ...structuredClone(entry.metadata),
      inputSchema: z.toJSONSchema(entry.input), outputSchema: z.toJSONSchema(entry.output),
      availability: entry.handler ? "available" : "unavailable",
      unavailableReason: entry.unavailableReason ?? null,
    }));
  }

  async execute(id: string, context: C, args: unknown): Promise<unknown> {
    const entry = this.entries.get(id);
    if (!entry) throw new CapabilityError("unknown", `Unknown capability: ${id}`);
    await this.authorize(context, entry.metadata.requiredPermissions);
    if (!entry.handler) throw new CapabilityError("unavailable", entry.unavailableReason ?? "Capability unavailable");
    // Approval-backed invocation will be connected to persistent approval records in Phase 1.5.
    // Until then fail closed; never accept a model/client-provided approval boolean.
    if (entry.metadata.approvalRequired) throw new CapabilityError("approval_required", "Persistent approval is required");
    let encoded: string | undefined;
    try { encoded = JSON.stringify(args); } catch { /* circular / non-JSON input */ }
    if (encoded === undefined || Buffer.byteLength(encoded) > entry.metadata.resources.maxInputBytes) {
      throw new CapabilityError("invalid_input", "Capability input is not bounded JSON");
    }
    const input = entry.input.safeParse(args);
    if (!input.success) throw new CapabilityError("invalid_input", "Capability input does not match its schema");
    const result = await entry.handler(context, input.data);
    const output = entry.output.safeParse(result);
    if (!output.success) throw new CapabilityError("invalid_output", "Capability output failed validation");
    return output.data;
  }
}
