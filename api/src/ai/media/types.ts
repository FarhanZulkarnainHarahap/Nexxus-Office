import { z } from "zod";

export const mediaFamilies = ["nano-banana", "gpt-image", "flux", "comfyui", "wan-video", "veo", "kling"] as const;
export const mediaOperation = z.enum(["image.generate", "image.edit", "video.generate"]);
export type MediaOperation = z.infer<typeof mediaOperation>;
export type MediaFamily = typeof mediaFamilies[number];
export type MediaArtifact = { data: Uint8Array; mimeType: string; synthetic: true };
export type MediaRequest = {
  operation: MediaOperation;
  prompt: string;
  referenceImages?: { data: Uint8Array; mimeType: "image/png" | "image/jpeg" | "image/webp" }[];
  signal?: AbortSignal;
};
export type MediaResult =
  | { status: "COMPLETED"; artifacts: MediaArtifact[]; providerJobId?: string }
  | { status: "PENDING"; providerJobId: string; pollUrl: string; operation: MediaOperation };
export type MediaAdapter = {
  submit(request: MediaRequest): Promise<MediaResult>;
  poll(job: Extract<MediaResult, { status: "PENDING" }>, signal?: AbortSignal): Promise<MediaResult>;
};
export class MediaError extends Error {
  constructor(public code: "CONFIGURATION_REQUIRED" | "UNVERIFIED" | "INVALID_INPUT" | "PROVIDER_FAILED" | "INVALID_ARTIFACT" | "CANCELLED", message: string) { super(message); }
}
const pointer = z.string().regex(/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/).refine(value => !value.split("/").some(key => ["__proto__", "constructor", "prototype"].includes(key)), "Unsafe JSON pointer");
/** All endpoints/templates are trusted operator configuration, never model-provided executable code. */
export const mediaConfigSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  family: z.enum(mediaFamilies),
  protocol: z.enum(["openai-images", "json-job", "json-response"]),
  model: z.string().min(1).max(200),
  baseUrl: z.url(),
  apiKeyEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/).optional(),
  authHeader: z.enum(["Authorization", "x-key", "x-goog-api-key"]).default("Authorization"),
  operations: z.array(mediaOperation).min(1),
  allowHttp: z.boolean().default(false),
  pollOrigins: z.array(z.url()).max(10).default([]),
  downloadOrigins: z.array(z.url()).max(10).default([]),
  maxResponseBytes: z.number().int().min(1024).max(64 * 1024 * 1024).default(32 * 1024 * 1024),
  timeoutMs: z.number().int().min(1000).max(300000).default(120000),
  // Generic JSON job binding supports provider-specific protocols without inventing URLs/model IDs.
  job: z.object({
    submitPath: z.string().min(1),
    body: z.record(z.string(), z.unknown()),
    promptPointer: pointer,
    modelPointer: pointer.optional(),
    referencePointer: pointer.optional(),
    idPointer: pointer.optional(),
    unwrapJobId: z.boolean().default(false),
    pollUrlPointer: pointer.optional(),
    pollPathTemplate: z.string().optional(),
    statusPointer: pointer.optional(),
    successStatuses: z.array(z.string()).default([]),
    failureStatuses: z.array(z.string()).default([]),
    resultPathTemplate: z.string().optional(),
    resultUrlPointer: pointer.optional(),
    resultBase64Pointer: pointer.optional(),
  }).strict().optional(),
}).strict().superRefine((value, ctx) => {
  if (value.protocol === "json-job" && (!value.job || !value.job.idPointer || !value.job.statusPointer || !value.job.successStatuses.length || (!value.job.pollUrlPointer && !value.job.pollPathTemplate) || (!value.job.resultUrlPointer && !value.job.resultBase64Pointer))) {
    ctx.addIssue({ code: "custom", message: "JSON job protocol requires explicit request, polling and output bindings" });
  }
  if (value.protocol === "json-response" && (!value.job || (!value.job.resultUrlPointer && !value.job.resultBase64Pointer))) ctx.addIssue({ code: "custom", message: "JSON response protocol requires explicit output bindings" });
  if (value.protocol === "openai-images" && value.operations.includes("video.generate")) ctx.addIssue({ code: "custom", message: "Image protocol cannot generate video" });
});
export type MediaConfig = z.infer<typeof mediaConfigSchema>;
