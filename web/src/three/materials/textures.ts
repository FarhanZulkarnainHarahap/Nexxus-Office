import * as THREE from "three";

/**
 * Procedural canvas textures used until licensed PBR texture sets (Poly Haven, CC0) are added
 * to public/textures and registered in the asset manifest. Deterministic (seeded) so every
 * client renders the same office.
 */

const cache = new Map<string, THREE.Texture>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

function finish(c: HTMLCanvasElement, repeat: [number, number], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wood(base: [number, number, number], seed: number) {
  const [c, g] = canvas(1024);
  const r = rng(seed);
  const plankH = 1024 / 8;
  for (let row = 0; row < 8; row++) {
    let x = -r() * 400;
    while (x < 1024) {
      const len = 380 + r() * 420;
      const v = (r() - 0.5) * 22;
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.8},${base[2] + v * 0.6})`;
      g.fillRect(x, row * plankH, len, plankH);
      // grain
      for (let i = 0; i < 26; i++) {
        const y = row * plankH + r() * plankH;
        g.strokeStyle = `rgba(${40 + r() * 30},${25 + r() * 20},${15},${0.05 + r() * 0.08})`;
        g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k <= 8; k++) g.lineTo(x + (len / 8) * k, y + Math.sin(k * 0.9 + r() * 3) * 2.2);
        g.stroke();
      }
      // seams
      g.fillStyle = "rgba(20,12,6,0.55)";
      g.fillRect(x, row * plankH, 2, plankH);
      x += len;
    }
    g.fillStyle = "rgba(20,12,6,0.5)";
    g.fillRect(0, row * plankH, 1024, 2);
  }
  return c;
}

function marble(seed: number, tint = [236, 233, 242]) {
  const [c, g] = canvas(1024);
  const r = rng(seed);
  g.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${150 + r() * 60},${140 + r() * 60},${170 + r() * 50},${0.03})`;
    g.beginPath();
    g.arc(r() * 1024, r() * 1024, 8 + r() * 40, 0, Math.PI * 2);
    g.fill();
  }
  for (let v = 0; v < 14; v++) {
    let x = r() * 1024, y = r() * 1024, a = r() * Math.PI * 2;
    g.strokeStyle = `rgba(${110 + r() * 40},${100 + r() * 40},${135 + r() * 40},${0.12 + r() * 0.2})`;
    g.lineWidth = 0.5 + r() * 2.2;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 70; s++) {
      a += (r() - 0.5) * 0.5;
      x += Math.cos(a) * 14;
      y += Math.sin(a) * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // tile joints (60 cm tiles → 4 per texture repeat of 2.4 m)
  g.fillStyle = "rgba(120,110,140,0.35)";
  for (let i = 0; i < 4; i++) {
    g.fillRect(i * 256, 0, 2, 1024);
    g.fillRect(0, i * 256, 1024, 2);
  }
  return c;
}

function speckle(base: [number, number, number], seed: number, chips: string[], tile = 0) {
  const [c, g] = canvas(512);
  const r = rng(seed);
  g.fillStyle = `rgb(${base.join(",")})`;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    g.fillStyle = chips[Math.floor(r() * chips.length)]!;
    g.globalAlpha = 0.25 + r() * 0.6;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3.5, 1 + r() * 3.5);
  }
  g.globalAlpha = 1;
  if (tile) {
    g.fillStyle = "rgba(0,0,0,0.35)";
    for (let i = 0; i < tile; i++) {
      g.fillRect((i * 512) / tile, 0, 2, 512);
      g.fillRect(0, (i * 512) / tile, 512, 2);
    }
  }
  return c;
}

function carpet(base: [number, number, number], seed: number) {
  const [c, g] = canvas(512);
  const r = rng(seed);
  g.fillStyle = `rgb(${base.join(",")})`;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 30000; i++) {
    const v = (r() - 0.5) * 30;
    g.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v},0.5)`;
    g.fillRect(r() * 512, r() * 512, 1, 1);
  }
  return c;
}

type FloorKey = "wood-oak" | "wood-walnut" | "marble-white" | "tile-terrazzo" | "carpet-sage" | "tile-raised" | "concrete";

const floorRecipes: Record<FloorKey, { make: () => HTMLCanvasElement; meters: number; roughness: number; metalness?: number }> = {
  "wood-oak": { make: () => wood([176, 128, 86], 11), meters: 4, roughness: 0.55 },
  "wood-walnut": { make: () => wood([112, 74, 50], 23), meters: 4, roughness: 0.5 },
  "marble-white": { make: () => marble(7, [188, 182, 198]), meters: 2.4, roughness: 0.5 },
  "tile-terrazzo": { make: () => speckle([214, 208, 222], 5, ["#8b5cf6", "#4b3f72", "#f5f3ff", "#a7a1b8"]), meters: 2, roughness: 0.35 },
  "carpet-sage": { make: () => carpet([96, 120, 104], 9), meters: 2, roughness: 0.95 },
  "tile-raised": { make: () => speckle([150, 150, 162], 3, ["#666", "#999", "#bbb"], 4), meters: 2.4, roughness: 0.6, metalness: 0.2 },
  concrete: { make: () => speckle([186, 182, 196], 13, ["#9a96a8", "#cfcbd8"]), meters: 3, roughness: 0.75 },
};

/** Texture for a floor surface of the given size in meters. */
export function floorTexture(key: string, width: number, depth: number) {
  const k = (key in floorRecipes ? key : "wood-oak") as FloorKey;
  const recipe = floorRecipes[k];
  const id = `${k}:${width}:${depth}`;
  let t = cache.get(id);
  if (!t) {
    const baseId = `base:${k}`;
    let base = cache.get(baseId);
    if (!base) {
      base = finish(recipe.make(), [1, 1]);
      cache.set(baseId, base);
    }
    t = base.clone();
    t.repeat.set(width / recipe.meters, depth / recipe.meters);
    t.needsUpdate = true;
    cache.set(id, t);
  }
  return { map: t, roughness: recipe.roughness, metalness: recipe.metalness ?? 0 };
}

export function woodTexture(kind: "oak" | "walnut" = "oak") {
  const id = `furniture-wood-${kind}`;
  let t = cache.get(id);
  if (!t) {
    t = finish(kind === "oak" ? wood([186, 140, 98], 41) : wood([110, 72, 48], 43), [0.5, 0.5]);
    cache.set(id, t);
  }
  return t;
}

export function marbleTexture() {
  let t = cache.get("furniture-marble");
  if (!t) {
    t = finish(marble(17, [240, 238, 245]), [0.6, 0.6]);
    cache.set("furniture-marble", t);
  }
  return t;
}
