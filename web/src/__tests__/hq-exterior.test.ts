import { describe, expect, it } from "vitest";
import type * as THREE from "three";
import { atriumSpec, buildAtrium, buildRoof, buildShellGeometry, finOffsets, inside, overlaps, roofLayout, SLAB } from "@/three/world/hqGeometry";

describe("HQ exterior geometry", () => {
  it("puts fins on every mullion and keeps them clear of the corner columns", () => {
    expect(finOffsets(6)).toEqual([1.5, 3, 4.5]);
    for (const len of [16, 18, 24, 28]) for (const t of finOffsets(len)) { expect(t).toBeGreaterThanOrEqual(0.5); expect(len - t).toBeGreaterThanOrEqual(0.5); }
  });

  it("omits fins behind the lobby on the two lobby storeys only", () => {
    const shell = (level: number) => ({ level, y0: (level - 1) * 3.6, y1: level * 3.6 - SLAB, w: 28, d: 18, first: level === 1 });
    const count = (g: ReturnType<typeof buildShellGeometry>) => g.solid.attributes.position!.count;
    const gap = { x0: -6.3, x1: 4.3, levels: [1, 2] };
    const withGap = [1, 2, 3].map((l) => count(buildShellGeometry([shell(l)], 0.02, gap)));
    const without = [1, 2, 3].map((l) => count(buildShellGeometry([shell(l)], 0.02)));
    expect(withGap[0]).toBeLessThan(without[0]!);
    expect(withGap[1]).toBeLessThan(without[1]!);
    expect(withGap[2]).toBe(without[2]); // third storey is above the lobby roof
  });

  it("sizes the lobby to two storeys and splits it at the second-floor line", () => {
    const a = atriumSpec(18, [3.6, 3.6]);
    expect(a.split).toBeCloseTo(3.6 - SLAB);
    expect(a.h).toBeCloseTo(7.2 - SLAB);
    expect(a.zFace).toBeCloseTo(-9.02);
    expect(a.door.h).toBeLessThan(a.split - 0.55); // door fits under the sign band
    const g = buildAtrium(a);
    const maxY = (geo: THREE.BufferGeometry) => { geo.computeBoundingBox(); return geo.boundingBox!.max.y; };
    expect(maxY(g.lowGlass)).toBeLessThanOrEqual(a.split + 1e-6);
    expect(maxY(g.highGlass)).toBeCloseTo(a.h);
    // Everything stays in front of the facade (never pokes into the interior).
    for (const geo of Object.values(g)) { geo.computeBoundingBox(); expect(geo.boundingBox!.max.z).toBeLessThanOrEqual(a.zFace + 1e-6); }
  });

  it("lays the roof garden and plant zone inside the parapet without overlaps", () => {
    for (const [w, d] of [[24, 16], [28, 18], [16, 12], [40, 24]] as const) {
      const L = roofLayout(w, d);
      const roofRect = { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
      const plant = [L.lift, ...L.ac, ...L.solar];
      for (const r of [L.garden, L.deck, L.lawn, L.pergola, ...L.beds, ...plant]) expect(inside(r, roofRect)).toBe(true);
      for (const r of [L.deck, L.lawn, L.pergola, ...L.beds]) expect(inside(r, L.garden)).toBe(true);
      for (const p of plant) expect(overlaps(p, L.garden)).toBe(false);
      for (let i = 0; i < plant.length; i++) for (let j = i + 1; j < plant.length; j++) expect(overlaps(plant[i]!, plant[j]!)).toBe(false);
      expect(overlaps(L.lawn, L.pergola)).toBe(false);
      expect(L.solar.length).toBeGreaterThan(0);
    }
  });

  it("builds roof geometry with separate light fixtures", () => {
    const r = buildRoof(24, 16, 13.95);
    expect(r.solid.attributes.position!.count).toBeGreaterThan(1000);
    expect(r.glow.attributes.position!.count).toBeGreaterThan(0);
    r.glow.computeBoundingBox();
    expect(r.glow.boundingBox!.min.y).toBeGreaterThan(13.95);
  });
});
