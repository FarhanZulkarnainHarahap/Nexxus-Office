import fs from "node:fs/promises";
import { z } from "zod";
import { mediaConfigSchema, mediaFamilies, MediaError, type MediaConfig, type MediaAdapter } from "./types.js";
import { OpenAIImageAdapter, JsonJobMediaAdapter } from "./adapters.js";
import type { MediaFetch } from "./transport.js";

/** Config lives on the server; neither credential values nor endpoints are exposed by catalog(). */
export class MediaProviderRegistry {
  private providers = new Map<string, { config: MediaConfig; adapter: MediaAdapter }>();
  constructor(configurations: unknown[] = [], private credentials: NodeJS.ProcessEnv = process.env, fetcher?: MediaFetch) {
    for (const value of configurations) {
      const config = mediaConfigSchema.parse(value);
      if (this.providers.has(config.id)) throw new MediaError("CONFIGURATION_REQUIRED", "Duplicate media provider ID");
      const adapter = config.protocol === "openai-images" ? new OpenAIImageAdapter(config, credentials, fetcher) : new JsonJobMediaAdapter(config, credentials, fetcher);
      this.providers.set(config.id, { config, adapter });
    }
  }
  catalog() {
    return mediaFamilies.flatMap(family => {
      const entries = [...this.providers.values()].filter(({ config }) => config.family === family);
      if (!entries.length) return [{ id: family, family, status: "CONFIGURATION_REQUIRED", operations: [] as string[], model: null as string | null, reason: "Configure an authorized endpoint, model/workflow and protocol bindings on the server", cancellationSupported: false }];
      return entries.map(({ config }) => ({ id: config.id, family, status: config.apiKeyEnv && !this.credentials[config.apiKeyEnv] ? "CONFIGURATION_REQUIRED" : "UNVERIFIED", operations: config.operations as string[], model: config.model as string | null, reason: "Requires actual provider execution and artifact validation; configuration is not verification", cancellationSupported: false }));
    });
  }
  get(id: string) {
    const entry = this.providers.get(id);
    if (!entry || (entry.config.apiKeyEnv && !this.credentials[entry.config.apiKeyEnv])) throw new MediaError("CONFIGURATION_REQUIRED", "Configure this media provider on the server before execution");
    return entry.adapter;
  }
}

export async function loadMediaProviders(configFile = process.env.MEDIA_PROVIDER_CONFIG_FILE): Promise<MediaProviderRegistry> {
  if (!configFile) return new MediaProviderRegistry();
  const stat = await fs.stat(configFile);
  if (!stat.isFile() || stat.size > 256 * 1024) throw new MediaError("CONFIGURATION_REQUIRED", "Media configuration file must be a JSON file under 256 KiB");
  const parsed = z.object({ providers: z.array(mediaConfigSchema).max(30) }).strict().parse(JSON.parse(await fs.readFile(configFile, "utf8")));
  return new MediaProviderRegistry(parsed.providers);
}
