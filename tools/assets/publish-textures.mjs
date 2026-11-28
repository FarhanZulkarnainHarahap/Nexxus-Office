#!/usr/bin/env node
/** Converts selected Poly Haven CC0 texture sets to web WebP (1K) in web/public/textures/<id>/{albedo,normal,rough}.webp */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(path.join(HERE, "optimize/package.json"))("sharp");
const SRC = path.join(HERE, "source/polyhaven/textures");
const OUT = path.resolve(HERE, "../../web/public/textures");
const IDS = ["herringbone_parquet", "wood_floor", "rectangular_parquet", "marble_tiles", "terrazzo_tiles", "poly_wool_herringbone", "concrete_tiles_02", "rubber_tiles", "white_plaster_02", "painted_plaster_wall", "walnut_veneer", "oak_veneer_01", "marble_01", "wood_floor_deck"];
const prov = JSON.parse(fs.readFileSync(path.join(HERE, "source/polyhaven/provenance.json"), "utf8"));
const list = [];
for (const id of IDS) {
  const dir = path.join(SRC, id);
  const files = fs.readdirSync(dir);
  const pick = (k) => files.find((f) => f.includes(`_${k}_`));
  fs.mkdirSync(path.join(OUT, id), { recursive: true });
  for (const [k, name, q] of [["Diffuse", "albedo", 82], ["nor_gl", "normal", 90], ["Rough", "rough", 80]]) {
    const f = pick(k);
    if (f) await sharp(path.join(dir, f)).resize(1024, 1024).webp({ quality: q }).toFile(path.join(OUT, id, `${name}.webp`));
  }
  list.push({ id, source: prov[id].source, authors: prov[id].authors, license: prov[id].license });
  console.log("texture", id);
}
fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({ textures: list }, null, 2));

// Derived: polished marble floor tiles (marble_01 + 2×2 grout grid per texture, ≈0.8 m tiles at 1.6 m repeat)
{
  const src = path.join(OUT, "marble_01");
  const dst = path.join(OUT, "marble_floor");
  fs.mkdirSync(dst, { recursive: true });
  const grid = (c, w) => Buffer.from(`<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><g fill="${c}"><rect x="0" y="0" width="${w}" height="1024"/><rect x="512" y="0" width="${w}" height="1024"/><rect x="0" y="0" width="1024" height="${w}"/><rect x="0" y="512" width="1024" height="${w}"/></g></svg>`);
  await sharp(path.join(src, "albedo.webp")).modulate({ brightness: 1.06 }).composite([{ input: grid("#b8b2c0", 3) }]).webp({ quality: 85 }).toFile(path.join(dst, "albedo.webp"));
  await sharp(path.join(src, "normal.webp")).toFile(path.join(dst, "normal.webp"));
  await sharp(path.join(src, "rough.webp")).linear(0.55, 0).composite([{ input: grid("#cccccc", 3) }]).webp({ quality: 80 }).toFile(path.join(dst, "rough.webp"));
  console.log("texture marble_floor (derived)");
}
