/**
 * Character manifest (/models/characters/characters.json): one shared licensed base VRM plus per-role
 * slots. A role with `model` set uses its own VRM 1.0 (e.g. exported from VRoid Studio) as-is; a role
 * without one (or whose model fails to load) falls back to the base model tinted with its palette.
 */
import { loadVrmTemplate, type Palette, type VrmTemplate } from "./vrm";
import type { Outfit } from "./outfits";

export type RoleSlot = { model: string | null; height: number; palette: Palette };
export type ModelEntry = { url: string; gender?: string; height: number; summary?: string; outfits?: Outfit[] };
export type Manifest = { base: { url: string }; roles: Record<string, RoleSlot>; models?: Record<string, ModelEntry>; owner?: { modelId: string; model: string; height: number } };
export type RoleTemplate = { template: VrmTemplate; palette: Palette; height: number; custom: boolean; outfits?: Outfit[] };

const outfitsOf = (m: Manifest, url: string) => Object.values(m.models ?? {}).find((x) => x.url === url)?.outfits;

const DEFAULT_SLOT: RoleSlot = { model: null, height: 1.6, palette: {} };

let manifestPromise: Promise<Manifest> | null = null;
export const getManifest = () => (manifestPromise ??= fetch("/models/characters/characters.json").then((r) => r.json() as Promise<Manifest>));

let castPromise: Promise<{ base: RoleTemplate; roles: Map<string, RoleTemplate> }> | null = null;

/** Loads the base template and every role-specific model once (failures are logged and fall back). */
export function getCast() {
  return (castPromise ??= (async () => {
    const m = await getManifest();
    const base = await loadVrmTemplate(m.base.url);
    const roles = new Map<string, RoleTemplate>();
    await Promise.all(
      Object.entries(m.roles).map(async ([key, slot]) => {
        if (slot.model) {
          try {
            roles.set(key, { template: await loadVrmTemplate(slot.model), palette: {}, height: slot.height, custom: true, outfits: outfitsOf(m, slot.model) });
            return;
          } catch (err) {
            console.warn(`[characters] ${key}: could not load ${slot.model}, using base model`, err);
          }
        }
        roles.set(key, { template: base, palette: slot.palette, height: slot.height, custom: false });
      }),
    );
    return { base: { template: base, palette: DEFAULT_SLOT.palette, height: DEFAULT_SLOT.height, custom: false }, roles };
  })());
}

export const roleTemplate = (cast: Awaited<ReturnType<typeof getCast>>, roleKey: string) => cast.roles.get(roleKey) ?? cast.base;

const modelCache = new Map<string, Promise<RoleTemplate>>();

/**
 * Template for an employee's own model (Employee.modelUrl, keyed by employee id in the database).
 * Height comes from the model catalogue; unknown or broken models fall back to the role default.
 */
export function getEmployeeTemplate(modelUrl: string | null | undefined, roleKey: string): Promise<RoleTemplate> {
  const key = `${modelUrl ?? ""}|${roleKey}`;
  let p = modelCache.get(key);
  if (!p) {
    p = (async () => {
      const cast = await getCast();
      const fallback = roleTemplate(cast, roleKey);
      if (!modelUrl || modelUrl === fallback.template.url) return fallback;
      const m = await getManifest();
      const entry = Object.values(m.models ?? {}).find((x) => x.url === modelUrl);
      try {
        return { template: await loadVrmTemplate(modelUrl), palette: {}, height: entry?.height ?? fallback.height, custom: true, outfits: entry?.outfits };
      } catch (err) {
        console.warn(`[characters] could not load ${modelUrl}, using the role default`, err);
        return fallback;
      }
    })();
    modelCache.set(key, p);
  }
  return p;
}

