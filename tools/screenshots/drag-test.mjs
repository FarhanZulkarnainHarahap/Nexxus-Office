// Automated pick-up/drag check (master prompt §12, §71). Usage: node tools/screenshots/drag-test.mjs <outDir>. Needs characters present (e.g. worker with SIMULATION_CLOCK=10:00).
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const OUT = process.argv[2] ?? "screenshots/drag"; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"), env: { ...process.env, LD_LIBRARY_PATH: path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu") }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
await p.goto("http://localhost:3000/login"); await p.fill("#email", "dev@nexxus.local"); await p.fill("#password", "nexxus-dev-password"); await p.click("button[type=submit]");
await p.waitForURL("http://localhost:3000/"); await p.waitForTimeout(20000);
await p.evaluate(() => { window.__nexxusUI.setState({ dock: ["employees"] }); window.__nexxusUI.getState().setGraphics("low"); });
await p.getByRole("button", { name: /Omar/ }).first().click();
await p.waitForTimeout(6000);
await p.evaluate(() => { const s = window.__nexxusUI.getState(); const t = s.cameraCommand && s.cameraCommand.target; if (t) s.camera("focus", t, 130); });
await p.waitForTimeout(9000);
const box = await p.locator('section[aria-label="Interactive 3D office"]').boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
const shot = (n) => p.screenshot({ path: path.join(OUT, n + ".png"), timeout: 180000, animations: "disabled" });
await shot("0-before");
// project the character nearest the viewport centre to screen space (chest height)
const target = await p.evaluate(() => {
  const { scene, camera, gl } = window.__nexxusGL;
  const r = gl.domElement.getBoundingClientRect();
  let best = null;
  scene.traverse((o) => {
    if (!o.userData?.nexxusCharacter || !o.visible) return;
    const v = o.getWorldPosition(o.position.clone()); v.y += 0.9; v.project(camera);
    const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
    const d = Math.hypot(sx - (r.left + r.width / 2), sy - (r.top + r.height / 2));
    if (!best || d < best.d) best = { sx, sy, d };
  });
  return best;
});
console.log("character on screen at", JSON.stringify(target));
let picked = false;
if (target) {
  await p.mouse.move(target.sx, target.sy); await p.mouse.down(); await p.waitForTimeout(900);
  const dragging = await p.evaluate(() => window.__nexxusChars?.getState().dragging ?? null);
  picked = Boolean(dragging); console.log("dragging:", dragging);
}
if (picked) {
  for (let i = 1; i <= 12; i++) { await p.mouse.move(target.sx + i * 24, target.sy + i * 10); await p.waitForTimeout(120); }
  await p.waitForTimeout(1500); await shot("1-dragging");
  await p.mouse.up(); await p.waitForTimeout(1200); await shot("2-landing");
  await p.waitForTimeout(5000); await shot("3-after");
  console.log("override:", JSON.stringify(await p.evaluate(() => window.__nexxusChars?.getState().overrides)));
} else console.log("could not pick a character");
console.log(errs.length ? "errors: " + errs.join(" | ") : "no page errors");
await b.close();
