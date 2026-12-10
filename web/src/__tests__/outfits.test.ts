import { describe, it, expect } from "vitest";
import { dayNumber, outfitFor, type Outfit } from "@/three/characters/outfits";

const wardrobe: Outfit[] = ["batik", "hoodie", "kemeja", "blazer-grey", "polo", "flannel"].map((id) => ({ id, name: id, url: `/o/${id}.webp` }));

describe("daily outfits", () => {
  it("counts days in the company timezone", () => {
    // 2026-12-09 23:30 UTC is already 2026-12-10 in Jakarta (UTC+7)
    const at = new Date("2026-12-09T23:30:00Z");
    expect(dayNumber(at, "Asia/Jakarta") - dayNumber(at, "UTC")).toBe(1);
    expect(dayNumber(new Date("2026-12-10T05:00:00Z"), "Asia/Jakarta")).toBe(dayNumber(at, "Asia/Jakarta"));
  });

  it("changes every day and cycles through the whole wardrobe", () => {
    const seen = new Set<string>();
    let prev: string | undefined;
    for (let day = 20000; day < 20000 + wardrobe.length + 1; day++) {
      const o = outfitFor("emp-1", wardrobe, day)?.id ?? "default";
      expect(o).not.toBe(prev);
      prev = o;
      seen.add(o);
    }
    expect(seen.size).toBe(wardrobe.length + 1); // every outfit + the model's own texture within one cycle
  });

  it("spreads employees sharing a model over different outfits on the same day", () => {
    const today = 20431;
    const picks = ["a", "b", "c", "d", "e", "f", "g"].map((id) => outfitFor(`employee-${id}`, wardrobe, today)?.id ?? "default");
    expect(new Set(picks).size).toBeGreaterThanOrEqual(4);
  });

  it("is deterministic and handles models without outfits", () => {
    expect(outfitFor("x", wardrobe, 123)).toEqual(outfitFor("x", wardrobe, 123));
    expect(outfitFor("x", undefined, 123)).toBeNull();
    expect(outfitFor("x", [], 123)).toBeNull();
  });
});
