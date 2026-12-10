/** Read-only gateway discovery. Run with node --import tsx --env-file=.env scripts/audit-gateway.ts. */
import fs from "node:fs/promises";
import path from "node:path";
const base = new URL(process.env.AI_PROVIDER_BASE_URL ?? "");
const headers = { Authorization: `Bearer ${process.env.AI_PROVIDER_API_KEY ?? ""}` };
const endpoint = (suffix: string) => new URL(`${base.pathname.replace(/\/$/, "")}/${suffix}`, base);
const response = await fetch(endpoint("models"), { headers, redirect: "error", signal: AbortSignal.timeout(15000) });
if (!response.ok) throw new Error(`Model discovery HTTP ${response.status}`);
const data = await response.json() as { data?: Array<Record<string, unknown>> };
if (!Array.isArray(data.data)) throw new Error("Model discovery did not return a data array");
const keys = ["vision", "pdf", "audioInput", "videoInput", "imageOutput", "audioOutput", "videoOutput", "imageEditing", "tools", "reasoning", "contextWindow", "maxOutput"];
const models = data.data.map((model) => ({
  id: String(model.id), provider: typeof model.owned_by === "string" ? model.owned_by : null,
  advertised: Object.fromEntries(keys.flatMap((key) => {
    const value = (model.capabilities as Record<string, unknown> | undefined)?.[key];
    return typeof value === "boolean" || typeof value === "number" ? [[key, value]] : [];
  })),
}));
const endpoints = [];
for (const suffix of ["images/generations", "images/edits", "videos"]) {
  // OPTIONS is read-only; its status never proves actual generation is supported.
  try {
    const r = await fetch(endpoint(suffix), { method: "OPTIONS", headers, redirect: "error", signal: AbortSignal.timeout(10000) });
    endpoints.push({ path: suffix, method: "OPTIONS", status: r.status, allow: r.headers.get("allow"), generationVerified: false });
    await r.body?.cancel();
  } catch { endpoints.push({ path: suffix, method: "OPTIONS", status: null, generationVerified: false }); }
}
const report = { checkedAt: new Date().toISOString(), source: "configured gateway /models", modelCount: models.length, models, endpointDiscovery: endpoints, note: "Advertised metadata and OPTIONS are not successful generation evidence. No media generation request was sent." };
const output = path.resolve("../docs/checkpoints/gateway-models-20261130.json");
await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ modelCount: models.length, imageOutputModels: models.filter(m => m.advertised.imageOutput === true).map(m => m.id), videoOutputModels: models.filter(m => m.advertised.videoOutput === true).map(m => m.id), imageEditingModels: models.filter(m => m.advertised.imageEditing === true).map(m => m.id), visionModels: models.filter(m => m.advertised.vision === true).length, endpointDiscovery: endpoints, report: output }));
