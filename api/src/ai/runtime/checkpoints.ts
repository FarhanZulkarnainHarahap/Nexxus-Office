import { z } from "zod";

/**
 * Small, durable execution record.  It intentionally holds references and stage data only:
 * prompts, provider responses, credentials, and file bytes must remain in their existing stores.
 */
export const executionCheckpointSchema = z.object({
  version: z.literal(1),
  stage: z.enum(["queued", "running", "waiting_input", "waiting_approval", "completed", "failed", "paused", "cancelled"]),
  updatedAt: z.string().datetime(),
  resumeFromExecutionId: z.string().cuid().optional(),
  provider: z.string().max(80).optional(),
  model: z.string().max(200).optional(),
  outputChars: z.number().int().min(0).max(10_000_000).optional(),
  questionCount: z.number().int().min(0).max(100).optional(),
  deliverableIds: z.array(z.string().cuid()).max(100).optional(),
  reason: z.string().max(500).optional(),
}).strict();

export type ExecutionCheckpoint = z.infer<typeof executionCheckpointSchema>;

export function checkpoint(stage: ExecutionCheckpoint["stage"], details: Omit<Partial<ExecutionCheckpoint>, "version" | "stage" | "updatedAt"> = {}): ExecutionCheckpoint {
  return executionCheckpointSchema.parse({ version: 1, stage, updatedAt: new Date().toISOString(), ...details });
}

/** Reads legacy/corrupt rows defensively; a bad checkpoint can never become executable input. */
export function readCheckpoint(value: unknown): ExecutionCheckpoint | null {
  const parsed = executionCheckpointSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
