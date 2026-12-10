import { MediaError, type MediaArtifact, type MediaConfig } from "./types.js";

export type MediaFetch = typeof fetch;
export class MediaTransport {
  readonly base: URL;
  constructor(readonly config: MediaConfig, private credentials: NodeJS.ProcessEnv = process.env, private fetcher: MediaFetch = fetch) {
    this.base = new URL(config.baseUrl);
    this.checkUrl(this.base, false);
  }
  private checkUrl(url: URL, download: boolean) {
    if (url.username || url.password || url.hash || !["https:", ...(this.config.allowHttp ? ["http:"] : [])].includes(url.protocol)) throw new MediaError("CONFIGURATION_REQUIRED", "Media endpoint requires an approved HTTP(S) URL without embedded credentials");
    const origins = download ? [this.base.origin, ...this.config.downloadOrigins.map(value => new URL(value).origin)] : [this.base.origin, ...this.config.pollOrigins.map(value => new URL(value).origin)];
    if (!origins.includes(url.origin)) throw new MediaError("INVALID_INPUT", "Media response attempted an unapproved origin");
  }
  url(value: string, download = false) {
    const url = new URL(value, this.base.href.endsWith("/") ? this.base : this.base.href + "/");
    this.checkUrl(url, download);
    return url;
  }
  async read(url: URL, init: RequestInit, download: boolean, signal?: AbortSignal) {
    this.checkUrl(url, download);
    if (signal?.aborted) throw new MediaError("CANCELLED", "Media operation cancelled");
    const headers = new Headers(init.headers);
    // Never forward provider credentials to artifact/CDN origins, including signed URLs.
    if (!download && url.origin === this.base.origin && this.config.apiKeyEnv) {
      const key = this.credentials[this.config.apiKeyEnv];
      if (!key) throw new MediaError("CONFIGURATION_REQUIRED", "Media provider credentials are not configured");
      headers.set(this.config.authHeader, this.config.authHeader === "Authorization" ? `Bearer ${key}` : key);
    }
    const bounded = AbortSignal.timeout(this.config.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, bounded]) : bounded;
    let response: Response;
    try { response = await this.fetcher(url, { ...init, headers, redirect: "error", signal: combined }); }
    catch { throw new MediaError(signal?.aborted ? "CANCELLED" : "PROVIDER_FAILED", "Media provider request failed or timed out"); }
    if (!response.ok) { await response.body?.cancel(); throw new MediaError("PROVIDER_FAILED", `Media provider returned HTTP ${response.status}`); }
    if (Number(response.headers.get("content-length")) > this.config.maxResponseBytes) { await response.body?.cancel(); throw new MediaError("INVALID_ARTIFACT", "Media response exceeds its byte budget"); }
    const reader = response.body?.getReader();
    if (!reader) throw new MediaError("INVALID_ARTIFACT", "Media provider returned an empty body");
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > this.config.maxResponseBytes) throw new MediaError("INVALID_ARTIFACT", "Media response exceeds its byte budget");
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => undefined); }
    return Buffer.concat(chunks);
  }
  async json(value: string, body?: unknown, signal?: AbortSignal) {
    const bytes = await this.read(this.url(value), { method: body === undefined ? "GET" : "POST", headers: body === undefined ? {} : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, false, signal);
    try { return JSON.parse(bytes.toString()) as unknown; } catch { throw new MediaError("PROVIDER_FAILED", "Media provider returned invalid JSON"); }
  }
  async download(value: string, signal?: AbortSignal) { return validateMedia(await this.read(this.url(value, true), {}, true, signal)); }
}

/** Signature checks reject HTML/JSON masquerading as an artifact; full decoding/QA is a later gate. */
export function validateMedia(input: Uint8Array): MediaArtifact {
  const bytes = Buffer.from(input);
  let mimeType: string | undefined;
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bytes.toString("ascii",12,16) === "IHDR") mimeType = "image/png";
  else if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217) mimeType = "image/jpeg";
  else if (bytes.length >= 16 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP") mimeType = "image/webp";
  else if (bytes.length >= 24 && bytes.toString("ascii",4,8) === "ftyp") mimeType = "video/mp4";
  else if (bytes.length >= 16 && bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) mimeType = "video/webm";
  if (!mimeType) throw new MediaError("INVALID_ARTIFACT", "Media response is not a supported image/video file");
  return { data: input, mimeType, synthetic: true };
}

export function decodeMedia(value: unknown, maxBytes: number) {
  if (typeof value !== "string" || !value || value.length > Math.ceil(maxBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new MediaError("INVALID_ARTIFACT", "Invalid or oversized base64 media");
  return validateMedia(Buffer.from(value, "base64"));
}
