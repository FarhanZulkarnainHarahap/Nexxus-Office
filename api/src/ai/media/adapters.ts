import { z } from "zod";
import { MediaError, type MediaAdapter, type MediaConfig, type MediaRequest, type MediaResult, type MediaArtifact } from "./types.js";
import { MediaTransport, decodeMedia, validateMedia, type MediaFetch } from "./transport.js";

function validateRequest(config: MediaConfig, request: MediaRequest) {
  if (!config.operations.includes(request.operation)) throw new MediaError("CONFIGURATION_REQUIRED", "Provider is not configured for this operation");
  if (!request.prompt.trim() || request.prompt.length > 32000 || (request.referenceImages?.length ?? 0) > 4) throw new MediaError("INVALID_INPUT", "Prompt or reference count exceeds the request limits");
  if (request.operation === "image.edit" && !request.referenceImages?.length) throw new MediaError("INVALID_INPUT", "Image editing requires an authorized reference image");
  for (const reference of request.referenceImages ?? []) {
    if (reference.data.byteLength > 10 * 1024 * 1024) throw new MediaError("INVALID_INPUT", "Reference image exceeds its byte budget");
    if (validateMedia(reference.data).mimeType !== reference.mimeType) throw new MediaError("INVALID_INPUT", "Reference image type does not match its bytes");
  }
}
function matchingArtifact(artifact: MediaArtifact, operation: MediaRequest["operation"]) {
  if (!artifact.mimeType.startsWith(operation === "video.generate" ? "video/" : "image/")) throw new MediaError("INVALID_ARTIFACT", "Provider returned the wrong media type");
  return artifact;
}
function getPointer(value: unknown, pointer: string): unknown {
  return pointer.split("/").slice(1).reduce<unknown>((current, key) => current && typeof current === "object" && Object.hasOwn(current, key) ? (current as Record<string, unknown>)[key] : undefined, value);
}
function setPointer(target: Record<string, unknown>, pointer: string, value: unknown) {
  const keys = pointer.split("/").slice(1);
  let object: Record<string, unknown> = target;
  for (const key of keys.slice(0,-1)) {
    const current = object[key];
    if (!current || typeof current !== "object") throw new MediaError("CONFIGURATION_REQUIRED", "Configured request binding does not exist in the template");
    object = current as Record<string, unknown>;
  }
  object[keys.at(-1)!] = value;
}

/** GPT Image and compatible authorized gateways. Model ID always comes from server configuration. */
export class OpenAIImageAdapter implements MediaAdapter {
  private transport: MediaTransport;
  constructor(private config: MediaConfig, credentials?: NodeJS.ProcessEnv, fetcher?: MediaFetch) { this.transport = new MediaTransport(config, credentials, fetcher); }
  async submit(request: MediaRequest): Promise<MediaResult> {
    validateRequest(this.config, request);
    let response: unknown;
    if (request.operation === "image.edit") {
      const form = new FormData();
      form.set("model", this.config.model); form.set("prompt", request.prompt);
      for (const [index, reference] of request.referenceImages!.entries()) form.append("image[]", new Blob([new Uint8Array(reference.data)], { type: reference.mimeType }), `reference-${index}.${reference.mimeType.split("/")[1]}`);
      const bytes = await this.transport.read(this.transport.url("images/edits"), { method: "POST", body: form }, false, request.signal);
      try { response = JSON.parse(bytes.toString()); } catch { throw new MediaError("PROVIDER_FAILED", "Provider returned invalid image response JSON"); }
    } else {
      if (request.referenceImages?.length) throw new MediaError("INVALID_INPUT", "Use image.edit for reference-based image changes");
      response = await this.transport.json("images/generations", { model: this.config.model, prompt: request.prompt, n: 1 }, request.signal);
    }
    const parsed = z.object({ data: z.array(z.object({ b64_json: z.string().optional(), url: z.string().optional() })).min(1).max(4) }).safeParse(response);
    if (!parsed.success) throw new MediaError("INVALID_ARTIFACT", "Provider did not return image data");
    const artifacts: MediaArtifact[] = [];
    for (const item of parsed.data.data) {
      const artifact = item.b64_json ? decodeMedia(item.b64_json, this.config.maxResponseBytes) : item.url ? await this.transport.download(item.url, request.signal) : null;
      if (!artifact) throw new MediaError("INVALID_ARTIFACT", "Provider returned an empty image item");
      artifacts.push(matchingArtifact(artifact, request.operation));
    }
    return { status: "COMPLETED", artifacts };
  }
  async poll(): Promise<MediaResult> { throw new MediaError("INVALID_INPUT", "This image protocol does not return asynchronous jobs"); }
}

/**
 * Explicit JSON protocol bindings for configured Nano Banana/FLUX/ComfyUI/Wan/Veo/Kling deployments.
 * No endpoint, workflow, model ID or response schema is guessed from a family name.
 * Submit and poll are separate so the runtime can persist job handles and avoid duplicate charges.
 */
export class JsonJobMediaAdapter implements MediaAdapter {
  private transport: MediaTransport;
  constructor(private config: MediaConfig, credentials?: NodeJS.ProcessEnv, fetcher?: MediaFetch) {
    if (!config.job) throw new MediaError("CONFIGURATION_REQUIRED", "Provider-specific JSON job bindings are required");
    this.transport = new MediaTransport(config, credentials, fetcher);
  }
  async submit(request: MediaRequest): Promise<MediaResult> {
    validateRequest(this.config, request);
    const bindings = this.config.job!;
    const body = structuredClone(bindings.body);
    setPointer(body, bindings.promptPointer, request.prompt);
    if (bindings.modelPointer) setPointer(body, bindings.modelPointer, this.config.model);
    if (request.referenceImages?.length) {
      if (!bindings.referencePointer) throw new MediaError("CONFIGURATION_REQUIRED", "Reference input binding is not configured");
      setPointer(body, bindings.referencePointer, request.referenceImages.map(reference => `data:${reference.mimeType};base64,${Buffer.from(reference.data).toString("base64")}`));
    }
    const response = await this.transport.json(bindings.submitPath, body, request.signal);
    if (this.config.protocol === "json-response") return { status: "COMPLETED", artifacts: [await this.artifact(response, request.operation, request.signal)] };
    const id = getPointer(response, bindings.idPointer!);
    if (typeof id !== "string" || !id || id.length > 512) throw new MediaError("PROVIDER_FAILED", "Provider did not return a valid job ID");
    const pollValue = bindings.pollUrlPointer ? getPointer(response, bindings.pollUrlPointer) : bindings.pollPathTemplate?.replace("{id}", encodeURIComponent(id));
    if (typeof pollValue !== "string") throw new MediaError("PROVIDER_FAILED", "Provider did not return a poll location");
    const pending: Extract<MediaResult, { status: "PENDING" }> = { status: "PENDING", providerJobId: id, pollUrl: this.transport.url(pollValue).href, operation: request.operation };
    return this.decode(response, pending, request.signal);
  }
  async poll(job: Extract<MediaResult, { status: "PENDING" }>, signal?: AbortSignal): Promise<MediaResult> {
    if (!this.config.operations.includes(job.operation)) throw new MediaError("INVALID_INPUT", "Job operation is not configured");
    const response = await this.transport.json(job.pollUrl, undefined, signal);
    const root = this.config.job!.unwrapJobId && response && typeof response === "object" && Object.hasOwn(response, job.providerJobId) ? (response as Record<string, unknown>)[job.providerJobId] : response;
    return this.decode(root, job, signal);
  }
  private async decode(response: unknown, pending: Extract<MediaResult, { status: "PENDING" }>, signal?: AbortSignal): Promise<MediaResult> {
    const bindings = this.config.job!;
    const status = getPointer(response, bindings.statusPointer!);
    if (typeof status === "string" && bindings.failureStatuses.includes(status)) throw new MediaError("PROVIDER_FAILED", "Provider reported a failed or moderated generation job");
    if (typeof status !== "string" || !bindings.successStatuses.includes(status)) return pending;
    return { status: "COMPLETED", providerJobId: pending.providerJobId, artifacts: [await this.artifact(response, pending.operation, signal)] };
  }
  private async artifact(response: unknown, operation: MediaRequest["operation"], signal?: AbortSignal) {
    const bindings = this.config.job!;
    const base64 = bindings.resultBase64Pointer ? getPointer(response, bindings.resultBase64Pointer) : undefined;
    const resultValue = bindings.resultUrlPointer ? getPointer(response, bindings.resultUrlPointer) : undefined;
    const url = typeof resultValue === "string" && bindings.resultPathTemplate ? bindings.resultPathTemplate.replace("{value}", encodeURIComponent(resultValue)) : resultValue;
    const artifact = base64 ? decodeMedia(base64, this.config.maxResponseBytes) : typeof url === "string" ? await this.transport.download(url, signal) : null;
    if (!artifact) throw new MediaError("INVALID_ARTIFACT", "Completed job has no downloadable media");
    return matchingArtifact(artifact, operation);
  }
}
