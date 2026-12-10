import { expect, it, vi } from "vitest";
import { mediaConfigSchema } from "../src/ai/media/types.js";
import { OpenAIImageAdapter, JsonJobMediaAdapter } from "../src/ai/media/adapters.js";
import { MediaProviderRegistry } from "../src/ai/media/registry.js";
import { MediaTransport } from "../src/ai/media/transport.js";

// Real 1x1 PNG fixture for protocol tests; never presented as provider-generated output.
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT1kAAAAASUVORK5CYII=";
const config = () => mediaConfigSchema.parse({ id: "test-images", family: "gpt-image", protocol: "openai-images", model: "fixture-model", baseUrl: "https://provider.example/v1", apiKeyEnv: "TEST_MEDIA_KEY", operations: ["image.generate", "image.edit"] });
const credentials = { TEST_MEDIA_KEY: "test-secret" };
const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
const request = { operation: "image.generate" as const, prompt: "test prompt" };

it("marks every unconfigured media family as CONFIGURATION_REQUIRED", () => {
  const registry = new MediaProviderRegistry();
  expect(registry.catalog()).toHaveLength(7);
  expect(registry.catalog().every(row => row.status === "CONFIGURATION_REQUIRED")).toBe(true);
  expect(() => registry.get("gpt-image")).toThrow("Configure");
});
it("configuration never claims live provider verification or exposes credentials", () => {
  const registry = new MediaProviderRegistry([config()], credentials);
  expect(registry.catalog().find(row => row.id === "test-images")?.status).toBe("UNVERIFIED");
  expect(JSON.stringify(registry.catalog())).not.toMatch(/test-secret|provider.example|TEST_MEDIA_KEY/);
});
it("submits the configured model and decodes actual returned image bytes", async () => {
  const fetcher = vi.fn(async () => response({ data: [{ b64_json: png }] }));
  const adapter = new OpenAIImageAdapter(config(), credentials, fetcher);
  const result = await adapter.submit(request);
  expect(result.status).toBe("COMPLETED");
  if (result.status === "COMPLETED") expect(Buffer.from(result.artifacts[0]!.data)).toEqual(Buffer.from(png, "base64"));
  const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
  expect(url.href).toBe("https://provider.example/v1/images/generations");
  expect(JSON.parse(init.body as string)).toEqual({ model: "fixture-model", prompt: "test prompt", n: 1 });
  expect(new Headers(init.headers).get("Authorization")).toBe("Bearer test-secret");
});
it("sends reference edits as multipart and rejects reference-free edits", async () => {
  const fetcher = vi.fn(async () => response({ data: [{ b64_json: png }] }));
  const adapter = new OpenAIImageAdapter(config(), credentials, fetcher);
  await expect(adapter.submit({ ...request, operation: "image.edit" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await adapter.submit({ ...request, operation: "image.edit", referenceImages: [{ data: Buffer.from(png, "base64"), mimeType: "image/png" }] });
  const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
  expect(url.pathname).toBe("/v1/images/edits");
  expect((init.body as FormData).get("image[]")).toBeInstanceOf(Blob);
});
it("rejects missing credentials without making a network request", async () => {
  const fetcher = vi.fn();
  await expect(new OpenAIImageAdapter(config(), {}, fetcher).submit(request)).rejects.toMatchObject({ code: "CONFIGURATION_REQUIRED" });
  expect(fetcher).not.toHaveBeenCalled();
});
it("rejects text-only or corrupted responses instead of inventing a media file", async () => {
  for (const value of [{ choices: [{ text: "Here is an image" }] }, { data: [] }, { data: [{ b64_json: Buffer.from("not an image").toString("base64") }] }]) {
    await expect(new OpenAIImageAdapter(config(), credentials, async () => response(value)).submit(request)).rejects.toMatchObject({ code: "INVALID_ARTIFACT" });
  }
});
it("blocks artifact SSRF and never forwards credentials to an allowed download origin", async () => {
  const blocked = new OpenAIImageAdapter(config(), credentials, async () => response({ data: [{ url: "http://169.254.169.254/latest/meta-data/" }] }));
  await expect(blocked.submit(request)).rejects.toThrow();
  const fetcher = vi.fn(async (_url, init) => {
    expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    return new Response(Buffer.from(png, "base64"));
  });
  const transport = new MediaTransport({ ...config(), downloadOrigins: ["https://cdn.example"] }, credentials, fetcher);
  expect((await transport.download("https://cdn.example/image.png")).mimeType).toBe("image/png");
});
it("enforces response byte limits including chunked bodies", async () => {
  const transport = new MediaTransport({ ...config(), maxResponseBytes: 1024 }, credentials, async () => new Response("x".repeat(1025)));
  await expect(transport.json("models")).rejects.toMatchObject({ code: "INVALID_ARTIFACT" });
});
it("honors cancellation before sending an external request", async () => {
  const fetcher = vi.fn();
  await expect(new OpenAIImageAdapter(config(), credentials, fetcher).submit({ ...request, signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "CANCELLED" });
  expect(fetcher).not.toHaveBeenCalled();
});
const jobConfig = () => mediaConfigSchema.parse({
  id: "job-provider", family: "flux", protocol: "json-job", model: "configured-model", baseUrl: "https://provider.example/", operations: ["image.generate"],
  job: { submitPath: "configured-submit", body: { prompt: "", model: "" }, promptPointer: "/prompt", modelPointer: "/model", idPointer: "/id", pollUrlPointer: "/polling_url", statusPointer: "/status", successStatuses: ["Ready"], failureStatuses: ["Failed"], resultUrlPointer: "/result/sample" },
});
it("separates submission and polling so a persisted job resumes without resubmission", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(response({ id: "job-1", polling_url: "https://provider.example/result/job-1", status: "Pending" }))
    .mockResolvedValueOnce(response({ status: "Ready", result: { sample: "https://provider.example/file.png" } }))
    .mockResolvedValueOnce(new Response(Buffer.from(png, "base64")));
  const adapter = new JsonJobMediaAdapter(jobConfig(), {}, fetcher);
  const job = await adapter.submit(request);
  expect(job.status).toBe("PENDING");
  if (job.status !== "PENDING") throw new Error("Expected job");
  expect((await adapter.poll(job)).status).toBe("COMPLETED");
  expect(fetcher.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
});
it("supports explicit synchronous JSON image bindings without inventing provider endpoints", async () => {
  const cfg = mediaConfigSchema.parse({ ...jobConfig(), family: "nano-banana", protocol: "json-response", job: { ...jobConfig().job, resultBase64Pointer: "/output/0/data" } });
  const adapter = new JsonJobMediaAdapter(cfg, {}, async () => response({ output: [{ data: png }] }));
  expect((await adapter.submit(request)).status).toBe("COMPLETED");
});
it("rejects unsafe template paths and misleading image/video operation configuration", () => {
  expect(() => mediaConfigSchema.parse({ ...jobConfig(), job: { ...jobConfig().job, promptPointer: "/__proto__/polluted" } })).toThrow();
  expect(() => mediaConfigSchema.parse({ ...config(), operations: ["video.generate"] })).toThrow();
});
