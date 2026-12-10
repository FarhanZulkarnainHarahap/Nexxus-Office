// Renders the animated header used in Nexxus Office emails (password reset, account notices):
// a night-time office tower whose windows light up in a wave, a gold shimmer sweeping across the
// "Nexxus Office" wordmark, twinkling stars and a light pulse along the bottom accent.
// Email clients don't run CSS animation, but every client (Gmail included) plays an animated GIF;
// Outlook desktop shows the first frame, so frame 0 is a complete still.
//
//   node tools/screenshots/email-header-gif.mjs [out.gif]
//   default out: web/public/email/nexxus-header.gif  (served at /email/nexxus-header.gif)
import { chromium } from "playwright-core";
import gifenc from "gifenc";
const { GIFEncoder, quantize, applyPalette } = gifenc;
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? path.join(here, "../../web/public/email/nexxus-header.gif");
const W = 1120, H = 280; // drawing coordinates (2x of the 560x140 display size)
const SCALE = 0.75, OW = W * SCALE, OH = H * SCALE; // encoded at 840x210 (1.5x) to keep the file small
const FRAMES = 30, DELAY = 80; // 2.4 s loop

const libs = path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu");
const exe = path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome");
const browser = await chromium.launch({ executablePath: exe, env: { ...process.env, LD_LIBRARY_PATH: libs } });
const page = await browser.newPage();
await page.setContent(`<canvas id="c" width="${OW}" height="${OH}"></canvas>`);

const frames = [];
for (let i = 0; i < FRAMES; i++) {
  const b64 = await page.evaluate(({ t, W, H, SCALE }) => {
    const c = document.getElementById("c");
    const ctx = c.getContext("2d");
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    const TAU = Math.PI * 2;
    const wave = (x) => 0.5 + 0.5 * Math.sin(TAU * x);
    const rand = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#08111f"); sky.addColorStop(1, "#142742");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(900, 300, 10, 900, 300, 420);
    glow.addColorStop(0, "rgba(212,185,138,0.12)"); glow.addColorStop(1, "rgba(212,185,138,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // stars (integer cycles per loop so the GIF loops seamlessly)
    for (let s = 0; s < 46; s++) {
      const x = rand(s) * W, y = rand(s + 99) * H * 0.62, k = 1 + (s % 2);
      const a = 0.15 + 0.7 * wave(t * k + rand(s + 7));
      ctx.fillStyle = `rgba(226,236,245,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, s % 5 === 0 ? 1.8 : 1.1, 0, TAU); ctx.fill();
    }

    // back skyline
    ctx.fillStyle = "#0e1b2e";
    [[640, 170, 60], [700, 140, 50], [1040, 120, 80], [1090, 180, 40], [590, 200, 50]].forEach(([x, y, w]) => ctx.fillRect(x, y, w, H - y));

    // towers with windows lighting up in a diagonal wave
    const tower = (x0, y0, cols, rows, seed) => {
      const cw = 20, ch = 13, gx = 10, gy = 9, pad = 16;
      const w = pad * 2 + cols * cw + (cols - 1) * gx;
      const body = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      body.addColorStop(0, "#132440"); body.addColorStop(1, "#0d192c");
      ctx.fillStyle = body; ctx.fillRect(x0, y0, w, H - y0);
      ctx.fillStyle = "rgba(212,185,138,0.55)"; ctx.fillRect(x0, y0, w, 3); // roof edge
      for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
        const base = rand(seed + r * 31 + col * 7);
        const lit = wave(t - r * 0.06 - col * 0.09 + base * 0.3);
        const on = base > 0.25 ? Math.pow(lit, 3) : 0.05;
        const x = x0 + pad + col * (cw + gx), y = y0 + 18 + r * (ch + gy);
        if (y + ch > H - 6) continue;
        ctx.fillStyle = "#1b2d4a"; ctx.fillRect(x, y, cw, ch);
        if (on > 0.04) {
          ctx.shadowColor = "rgba(242,196,109,0.9)"; ctx.shadowBlur = 14 * on;
          ctx.fillStyle = `rgba(242,196,109,${(0.15 + 0.85 * on).toFixed(3)})`; ctx.fillRect(x, y, cw, ch);
          ctx.shadowBlur = 0;
        }
      }
    };
    tower(770, 46, 6, 11, 1);
    tower(985, 104, 3, 8, 50);

    // wordmark
    ctx.textBaseline = "alphabetic";
    ctx.font = 'bold 70px "Ubuntu Sans", "Ubuntu", sans-serif';
    const x = 64, y = 150, first = "Nexxus ", second = "Office";
    const w1 = ctx.measureText(first).width, w2 = ctx.measureText(second).width;
    ctx.fillStyle = "#e2ecf5"; ctx.fillText(first, x, y);
    ctx.fillStyle = "#d4b98a"; ctx.fillText(second, x + w1, y);

    // shimmer across the wordmark during the first half of the loop
    const p = t / 0.5;
    if (p < 1) {
      const m = document.createElement("canvas"); m.width = c.width; m.height = c.height;
      const mc = m.getContext("2d"); mc.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      mc.font = ctx.font; mc.fillStyle = "#fff"; mc.fillText(first + second, x, y);
      mc.globalCompositeOperation = "source-in";
      const cx = x - 160 + p * (w1 + w2 + 320);
      const band = mc.createLinearGradient(cx - 90, 0, cx + 90, 0);
      band.addColorStop(0, "rgba(255,248,230,0)"); band.addColorStop(0.5, "rgba(255,248,230,0.95)"); band.addColorStop(1, "rgba(255,248,230,0)");
      mc.fillStyle = band; mc.fillRect(0, 0, W, H);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(m, 0, 0); ctx.restore();
    }

    // tagline
    ctx.font = '600 19px "Ubuntu Sans", "Ubuntu", sans-serif';
    ctx.letterSpacing = "5px";
    ctx.fillStyle = "#8fa8c2"; ctx.fillText("YOUR VIRTUAL AI OFFICE", x + 4, y + 46);
    ctx.letterSpacing = "0px";

    // bottom accent with a travelling light pulse
    const line = ctx.createLinearGradient(0, 0, W, 0);
    line.addColorStop(0, "#8a6d3b"); line.addColorStop(0.5, "#d4b98a"); line.addColorStop(1, "#8a6d3b");
    ctx.fillStyle = line; ctx.fillRect(0, H - 5, W, 5);
    const px = t * (W + 400) - 200;
    const pulse = ctx.createRadialGradient(px, H - 3, 0, px, H - 3, 140);
    pulse.addColorStop(0, "rgba(255,240,205,0.95)"); pulse.addColorStop(1, "rgba(255,240,205,0)");
    ctx.fillStyle = pulse; ctx.fillRect(px - 140, H - 12, 280, 12);

    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let bin = ""; const CH = 0x8000;
    for (let i = 0; i < data.length; i += CH) bin += String.fromCharCode.apply(null, data.subarray(i, i + CH));
    return btoa(bin);
  }, { t: i / FRAMES, W, H, SCALE });
  frames.push(new Uint8Array(Buffer.from(b64, "base64")));
}
await browser.close();

// One global palette (255 colours + 1 transparent slot) keeps colours stable between frames. Frames
// after the first store only pixels that changed; unchanged ones are transparent over the previous
// frame (dispose = keep), which is what makes the file small.
const sample = new Uint8Array(frames.filter((_, i) => i % 4 === 0).reduce((n, f) => n + f.length, 0));
let o = 0; for (const [i, f] of frames.entries()) if (i % 4 === 0) { sample.set(f, o); o += f.length; }
const palette = quantize(sample, 255);
const TRANSPARENT = palette.length;
palette.push([255, 0, 255]);
while (palette.length < 256) palette.push([0, 0, 0]);
const gif = GIFEncoder();
let prev = null;
frames.forEach((f, i) => {
  const idx = applyPalette(f, palette.slice(0, TRANSPARENT));
  if (!prev) {
    gif.writeFrame(idx, OW, OH, { palette, delay: DELAY, repeat: 0, dispose: 1 });
  } else {
    const delta = idx.slice();
    for (let p = 0; p < idx.length; p++) if (idx[p] === prev[p]) delta[p] = TRANSPARENT;
    gif.writeFrame(delta, OW, OH, { delay: DELAY, transparent: true, transparentIndex: TRANSPARENT, dispose: 1 });
  }
  prev = idx;
});
gif.finish();
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, gif.bytes());
console.log(`${out}: ${FRAMES} frames, ${(gif.bytes().length / 1024).toFixed(0)} KB`);
