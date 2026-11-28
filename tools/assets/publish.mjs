#!/usr/bin/env node
/**
 * Publishes processed assets to the web app:
 *   build/raw/<id>.glb  --gltf-transform (meshopt + webp, ≤1K textures)-->  web/public/models/<dir>/<id>.glb
 *   build/thumbnails/<id>.png  -->  web/public/models/thumbnails/<id>.png
 * and writes web/public/models/manifest.json (consumed by the web app and by `npm run assets:sync` in api/).
 *
 * Usage: node tools/assets/publish.mjs [ids...]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, "../../web/public/models");
const BUILD = path.join(HERE, "build");
const CLI = path.join(HERE, "optimize/node_modules/.bin/gltf-transform");

const spec = JSON.parse(fs.readFileSync(path.join(HERE, "assets.json"), "utf8"));
const report = JSON.parse(fs.readFileSync(path.join(BUILD, "report.json"), "utf8"));
const prov = JSON.parse(fs.readFileSync(path.join(HERE, "source/polyhaven/provenance.json"), "utf8"));
const meta = JSON.parse(fs.readFileSync(path.join(HERE, "metadata.json"), "utf8"));

const DIRS = {
  desks: "furniture/desks", chairs: "furniture/chairs", computers: "furniture/electronics", electronics: "furniture/electronics",
  sofas: "furniture/sofas", tables: "furniture/sofas", storage: "furniture/storage", kitchen: "furniture/kitchen",
  entertainment: "furniture/recreation", plants: "decorations/plants", lighting: "decorations/lighting",
  decorations: "decorations/accessories", doors: "architecture/doors", architecture: "architecture/walls",
};

const phIds = new Set(spec.assets.map((a) => a.id));
const only = new Set(process.argv.slice(2));
const entries = [];
for (const [id, r] of Object.entries(report)) {
  const s = spec.assets.find((a) => a.id === id);
  const custom = r.source === "custom";
  if (!custom && !phIds.has(id)) continue; // dropped
  const name = custom ? r.name : s.name;
  const category = custom ? r.category : s.category;
  const dir = id === "staircase" ? "architecture/stairs" : DIRS[category] ?? "furniture";
  const out = path.join(WEB, dir, `${id}.glb`);
  const raw = path.join(BUILD, "raw", `${id}.glb`);
  if (!only.size || only.has(id)) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const small = Math.max(r.dimensions.width, r.dimensions.depth, r.dimensions.height) < 0.6;
    const base = ["--compress", "meshopt", "--texture-compress", "webp", "--instance", "false", "--join", "false", "--flatten", "false", "--palette", "false"];
    // LOD0: cap very dense photoscans (~50k tris); everything else keeps full detail.
    const cap = r.triangles > 50000 ? ["--simplify", "true", "--simplify-ratio", (50000 / r.triangles).toFixed(3), "--simplify-error", "0.002"] : ["--simplify", "false"];
    execFileSync(CLI, ["optimize", raw, out, ...base, "--texture-size", small ? "512" : "1024", ...cap], { stdio: "pipe" });
    // LOD1: ~25% triangles, 512px textures — used when the camera is zoomed out.
    const lodOut = out.replace(/\.glb$/, ".lod1.glb");
    if (r.triangles > 8000) {
      execFileSync(CLI, ["optimize", raw, lodOut, ...base, "--texture-size", "512", "--simplify", "true", "--simplify-ratio", Math.min(0.25, 12000 / r.triangles).toFixed(3), "--simplify-error", "0.01"], { stdio: "pipe" });
    } else if (fs.existsSync(lodOut)) fs.rmSync(lodOut);
    if (r.triangles > 20000) {
      // LOD1 for heavy assets (used when zoomed out / on low graphics)
      execFileSync(CLI, ["simplify", out, out.replace(/\.glb$/, ".lod1.glb"), "--ratio", "0.2", "--error", "0.01"], { stdio: "pipe" });
    }
    fs.mkdirSync(path.join(WEB, "thumbnails"), { recursive: true });
    fs.copyFileSync(path.join(BUILD, "thumbnails", `${id}.png`), path.join(WEB, "thumbnails", `${id}.png`));
  }
  const p = custom ? null : prov[s.source.split(":")[1]];
  const m = meta[id] ?? {};
  const { width, depth, height } = r.dimensions;
  entries.push({
    id, name, category,
    glbUrl: `/models/${dir}/${id}.glb`,
    lodUrls: fs.existsSync(path.join(WEB, dir, `${id}.lod1.glb`)) ? [`/models/${dir}/${id}.lod1.glb`] : [],
    thumbnailUrl: `/models/thumbnails/${id}.png`,
    dimensions: { width, depth, height },
    defaultRotation: m.defaultRotation ?? 0,
    defaultScale: 1,
    placement: m.placement ?? "floor",           // floor | surface | wall | ceiling
    mountHeight: m.mountHeight ?? (m.placement === "ceiling" ? 2.8 - height : 0),
    mountHeight: m.mountHeight ?? 0,             // wall/ceiling items: height of the model's base above the floor
    lod1Url: r.triangles > 20000 ? `/models/${dir}/${id}.lod1.glb` : null,
    collision: m.collision ?? { type: "box", width, depth, height },
    interactionPoints: m.interactionPoints ?? [],
    seats: m.seats ?? [],
    materialOptions: m.materialOptions ?? [],
    triangles: r.triangles,
    fileBytes: fs.existsSync(out) ? fs.statSync(out).size : null,
    source: custom
      ? { kind: "custom", origin: "tools/assets/blender/build_custom.py", author: "Nexxus project (original)", license: "Project-owned", attribution: null }
      : { kind: "polyhaven", origin: p.source, author: p.authors.join(", "), license: p.license, attribution: `“${p.name}” by ${p.authors.join(", ")} — Poly Haven (CC0)`, sourceFormat: `glTF ${p.resolution}` },
  });
  if (!only.size || only.has(id)) console.log(`published ${id} → ${dir} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}
entries.sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
fs.writeFileSync(path.join(WEB, "manifest.json"), JSON.stringify({ generatedAt: new Date().toISOString(), units: "meters", front: "+Z", assets: entries }, null, 2));
console.log(`manifest: ${entries.length} assets`);
