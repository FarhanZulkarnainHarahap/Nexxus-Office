// Automated RTS control check (master prompt v3 §16–24, §41). Usage: node tools/screenshots/rts-test.mjs <outDir>
// Needs characters present (e.g. worker with SIMULATION_CLOCK=10:00).
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const OUT = process.argv[2] ?? "screenshots/rts"; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"), env: { ...process.env, LD_LIBRARY_PATH: path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu") }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
await p.goto("http://localhost:3000/login"); await p.fill("#email", "dev@nexxus.local"); await p.fill("#password", "nexxus-dev-password"); await p.click("button[type=submit]");
await p.waitForURL("http://localhost:3000/"); await p.waitForTimeout(20000);
await p.evaluate(() => { window.__nexxusUI.setState({ dock: [] }); window.__nexxusUI.getState().setGraphics("low"); window.__nexxusUI.getState().setFloor(2); });
await p.waitForTimeout(9000);
const shot = (n) => p.screenshot({ path: path.join(OUT, n + ".png"), timeout: 180000, animations: "disabled" });
const chars = () => p.evaluate(() => {
  const { scene, camera, gl } = window.__nexxusGL; const r = gl.domElement.getBoundingClientRect(); const out = [];
  scene.traverse((o) => { const id = o.userData?.employeeId; if (!id) return; const v = o.getWorldPosition(o.position.clone()); v.y += 0.9; v.project(camera); out.push({ id, x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }); });
  return out;
});
const st = () => p.evaluate(() => { const s = window.__nexxusChars.getState(); return { sel: s.selection, primary: window.__nexxusUI.getState().selectedEmployeeId, overrides: Object.fromEntries(Object.entries(s.overrides).map(([k, v]) => [k.slice(-5), v.kind === "spot" ? v.pos.map((n) => +n.toFixed(2)) : v.objectId])), queues: Object.fromEntries(Object.entries(s.queues).map(([k, v]) => [k.slice(-5), v.length])), moveMode: s.moveMode }; });
let cs = await chars(); console.log("characters on L2:", cs.length);
const c0 = cs[0];
// 1. click → select + bubble
await p.mouse.click(c0.x, c0.y); await p.waitForTimeout(4000); await shot("1-selected-bubble");
console.log("after click:", JSON.stringify(await st()));
// 2. Move (M) via the bubble button, then click the floor, then Shift+click a waypoint
await p.getByRole("button", { name: /Move \(M\)/ }).first().click(); await p.waitForTimeout(800);
console.log("move mode:", (await st()).moveMode ? "on" : "off");
await p.mouse.click(c0.x - 220, c0.y + 140); await p.waitForTimeout(800);
await p.keyboard.press("m"); await p.waitForTimeout(400);
await p.keyboard.down("Shift"); await p.mouse.click(c0.x - 40, c0.y + 260); await p.keyboard.up("Shift");
await p.waitForTimeout(1500); await shot("2-move-path-preview");
console.log("after move + waypoint:", JSON.stringify(await st()));
await p.waitForTimeout(9000); await shot("3-walking");
// 3. Ctrl+drag box select over all visible characters
cs = await chars();
const xs = cs.map((c) => c.x), ys = cs.map((c) => c.y);
await p.keyboard.down("Control");
await p.mouse.move(Math.min(...xs) - 60, Math.min(...ys) - 80); await p.mouse.down();
await p.mouse.move((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, { steps: 5 });
await p.mouse.move(Math.max(...xs) + 60, Math.max(...ys) + 80, { steps: 5 });
await p.waitForTimeout(600); await shot("4-box-selecting");
await p.mouse.up(); await p.keyboard.up("Control"); await p.waitForTimeout(2500);
console.log("after box select:", JSON.stringify(await st()));
await shot("5-group-selected");
// 4. right-click the floor = group move in formation
const box = await p.locator('section[aria-label="Interactive 3D office"]').boundingBox();
await p.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.62, { button: "right" });
await p.waitForTimeout(1500);
console.log("after group right-click:", JSON.stringify(await st()));
await p.waitForTimeout(12000); await shot("6-group-formation");
// 5. S stops, H holds
await p.keyboard.press("h"); await p.waitForTimeout(500);
console.log("held:", JSON.stringify(await p.evaluate(() => Object.keys(window.__nexxusChars.getState().held).length)));
console.log(errs.length ? "errors: " + errs.join(" | ") : "no page errors");
await b.close();
