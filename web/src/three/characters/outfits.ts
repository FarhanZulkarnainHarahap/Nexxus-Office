/**
 * Daily outfits. A character model can list outfit textures (characters.json → models.<id>.outfits; produced by
 * tools/assets/optimize/outfit.mjs from Meshy retextures on the same UVs). Each employee wears one per day:
 *   index = (hash(employeeId) + dayNumber) mod (outfits + 1)   — 0 is the model's own texture.
 * So the outfit changes every day, and employees sharing a model are spread over different outfits.
 * Only the base-colour texture is swapped (same mesh, same rig, same face).
 */
import * as THREE from "three";

export type Outfit = { id: string; name: string; url: string };

/** Whole days since 1970-01-01 in the given IANA timezone (browser zone when omitted/unknown). */
export function dayNumber(at: Date, timeZone?: string): number {
  let y = at.getFullYear(), m = at.getMonth() + 1, d = at.getDate();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    if (Number.isFinite(get("year"))) { y = get("year"); m = get("month"); d = get("day"); }
  } catch {
    /* unknown timezone → browser date */
  }
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The outfit for an employee on a day, or null for the model's own texture. */
export function outfitFor(employeeId: string, outfits: Outfit[] | undefined, day: number): Outfit | null {
  if (!outfits?.length) return null;
  const n = outfits.length + 1;
  const i = (((hash(employeeId) + day) % n) + n) % n;
  return i === 0 ? null : outfits[i - 1]!;
}

const cache = new Map<string, Promise<THREE.Texture | null>>();

/** Loads (once) an outfit texture configured like the glTF base colour it replaces. Failures → null (keep default). */
export function loadOutfitTexture(url: string): Promise<THREE.Texture | null> {
  let p = cache.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(url).then(
      (tex) => {
        tex.flipY = false; // glTF UV convention
        tex.colorSpace = THREE.SRGBColorSpace;
        // same sampling as instantiate(): packed UV atlases bleed when mipmapped
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        return tex;
      },
      (err) => {
        console.warn(`[characters] outfit ${url} failed to load; using the default texture`, err);
        return null;
      },
    );
    cache.set(url, p);
  }
  return p;
}
