// Brand pipeline: the owner's Nexxus Office logo (transparent PNG) → every web variant.
//   web/public/brand/nexxus-office-logo.{png,webp}  full lockup (building + wordmark), trimmed, ≤ 720 px wide
//   web/public/brand/nexxus-office-mark.{png,webp}  building mark only (wordmark cropped off), square, 256 px
//   web/src/app/icon.png (512), apple-icon.png (180, on the app's dark background), favicon.ico (32 + 16, PNG-in-ICO)
// The source file is copied untouched to web/public/brand/source/ so the original is preserved.
// Usage: node tools/assets/optimize/brand.mjs <path-to-logo.png>
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error("usage: node tools/assets/optimize/brand.mjs <logo.png>"); process.exit(1); }
const BRAND = path.join(ROOT, "web/public/brand");
const APP = path.join(ROOT, "web/src/app");
fs.mkdirSync(path.join(BRAND, "source"), { recursive: true });
fs.copyFileSync(src, path.join(BRAND, "source", path.basename(src)));

// 1. Trim the transparent border (alpha below ~6% counts as empty: removes faint glow specks).
const trimmed = await sharp(src).ensureAlpha().trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 15 }).png().toBuffer();
const { data, info } = await sharp(trimmed).raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

// 2. Find the gap between the building mark and the wordmark: the row band with the least opaque coverage
//    in the 55–85 % height range.
const rowCover = new Float64Array(H);
for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) s += data[(y * W + x) * 4 + 3] > 128 ? 1 : 0; rowCover[y] = s / W; }
let cut = Math.round(H * 0.68), best = Infinity;
for (let y = Math.round(H * 0.55); y < Math.round(H * 0.85); y++) {
  const win = (rowCover[y - 2] ?? 0) + rowCover[y] + (rowCover[y + 2] ?? 0);
  if (win < best) { best = win; cut = y; }
}

// 3. Full lockup.
const full = sharp(trimmed).resize({ width: Math.min(720, W), withoutEnlargement: true });
await full.clone().png({ compressionLevel: 9, palette: false }).toFile(path.join(BRAND, "nexxus-office-logo.png"));
await full.clone().webp({ quality: 90, alphaQuality: 95 }).toFile(path.join(BRAND, "nexxus-office-logo.webp"));

// 4. Building mark: everything above the gap, trimmed again, padded to a square.
const markRaw = await sharp(trimmed).extract({ left: 0, top: 0, width: W, height: cut }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 15 }).png().toBuffer();
const square = async (size, background = { r: 0, g: 0, b: 0, alpha: 0 }, pad = 0.06) => {
  const inner = Math.round(size * (1 - pad * 2));
  const m = await sharp(markRaw).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: m, gravity: "centre" }]).png().toBuffer();
};
fs.writeFileSync(path.join(BRAND, "nexxus-office-mark.png"), await square(256));
await sharp(await square(256)).webp({ quality: 90, alphaQuality: 95 }).toFile(path.join(BRAND, "nexxus-office-mark.webp"));
fs.writeFileSync(path.join(APP, "icon.png"), await square(512));
fs.writeFileSync(path.join(APP, "apple-icon.png"), await square(180, { r: 0x10, g: 0x0d, b: 0x1c, alpha: 1 }, 0.1));

// 5. favicon.ico with PNG payloads (supported by every current browser).
const icoImages = [await square(32, undefined, 0.02), await square(16, undefined, 0)];
const header = Buffer.alloc(6 + 16 * icoImages.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(icoImages.length, 4);
let offset = header.length;
icoImages.forEach((png, i) => {
  const size = i === 0 ? 32 : 16, e = 6 + i * 16;
  header.writeUInt8(size, e); header.writeUInt8(size, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6); header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
fs.writeFileSync(path.join(APP, "favicon.ico"), Buffer.concat([header, ...icoImages]));

console.log(`source ${W}×${H} (trimmed), mark/wordmark split at row ${cut} (${((cut / H) * 100).toFixed(0)} %)`);
for (const f of ["nexxus-office-logo.png", "nexxus-office-logo.webp", "nexxus-office-mark.png", "nexxus-office-mark.webp"]) console.log(`  public/brand/${f}  ${(fs.statSync(path.join(BRAND, f)).size / 1024).toFixed(0)} KB`);
console.log("  src/app/icon.png, apple-icon.png, favicon.ico");
