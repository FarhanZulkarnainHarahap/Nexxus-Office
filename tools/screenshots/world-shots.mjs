// Consistent before/after world screenshots. Usage: node tools/screenshots/world-shots.mjs <outDir> [graphics=medium] [baseUrl]
// Poses are fixed so runs are comparable; needs the local stack (web :3000, API :4000).
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const OUT = process.argv[2] ?? "screenshots/world"; const Q = process.argv[3] ?? "medium"; const BASE = process.argv[4] ?? "http://localhost:3000";
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"), env: { ...process.env, LD_LIBRARY_PATH: path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu") }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); p.on("console", (m) => m.type() === "error" && !/socket|WebSocket/.test(m.text()) && errs.push("console: " + m.text().slice(0, 200)));
await p.goto(BASE + "/login"); await p.fill("#email", "dev@nexxus.local"); await p.fill("#password", "nexxus-dev-password"); await p.click("button[type=submit]");
await p.waitForURL(BASE + "/"); await p.waitForTimeout(20000);
await p.evaluate((q) => { const ui = window.__nexxusUI; ui.setState({ dock: [] }); ui.getState().setLightMode?.("day"); ui.getState().setGraphics(q); ui.getState().setFloor(1); }, Q);
await p.waitForTimeout(8000);
const perfAt = async (name) => console.log("perf@" + name, JSON.stringify(await p.evaluate(() => { const x = window.__nexxusPerf ?? {}; return { drawCalls: x.drawCalls, triangles: x.triangles, geometries: x.geometries, textures: x.textures }; })));
const shot = async (name, wait = 9000) => { await p.waitForTimeout(wait); await p.screenshot({ path: path.join(OUT, name + ".png"), timeout: 240000, animations: "disabled" }); console.log("shot", name); };
const iso = (zoom, target = [0, 0, 0]) => p.evaluate(([z, t]) => { const ui = window.__nexxusUI.getState(); if (ui.cameraMode !== "isometric") ui.setCameraMode("isometric"); ui.camera("focus", t, z); }, [zoom, target]);
const persp = (pos, look) => p.evaluate(async ([pp, l]) => { const ui = window.__nexxusUI; if (ui.getState().cameraMode !== "free") { ui.getState().setCameraMode("free"); await new Promise((r) => setTimeout(r, 3000)); } await window.__nexxusCam?.setLookAt(...pp, ...l, false); }, [pos, look]);
await iso(5); await shot("01-city-overview", 12000); await perfAt("01");
await iso(14); await shot("02-district");
await iso(30); await shot("03-office-L1"); await perfAt("03");
await persp([62, 26, 62], [0, 3, 0]); await shot("04-exterior-street", 12000);
await persp([30, 6, 44], [0, 4, 0]); await shot("05-exterior-entrance");
await p.evaluate(() => window.__nexxusUI.getState().setFloor(2)); await iso(30); await shot("06-office-L2", 12000);
await iso(80, [-8, 0, -6]); await shot("07-L2-closeup");
await p.evaluate(() => window.__nexxusUI.getState().setFloor(3)); await iso(30); await shot("08-office-L3", 12000); await perfAt("08");
// Added with the world redesign (no "before" counterpart): entrance, street level, L3 overview, night.
await iso(6); await shot("09-overview-from-L3", 10000);
await p.evaluate(() => window.__nexxusUI.getState().setFloor(1));
await persp([-4, 6, -46], [-1, 2.5, -9]); await shot("10-entrance-front", 12000);
await persp([24, 5, 23], [40, 0.5, 40]); await shot("11-street-junction");
await p.evaluate(() => { const s = window.__nexxusUI.getState(); if (s.setLightMode) s.setLightMode("night"); else if (!s.night) s.toggleNight?.(); });
await iso(6); await shot("12-night-overview", 10000);
// Dusk (auto mode with a forced hour; the clock hook re-syncs within 30 s, so shoot quickly).
await p.evaluate(async () => { const s = window.__nexxusUI.getState(); if (!s.setSunHour) return; s.setLightMode("auto"); await new Promise((r) => setTimeout(r, 1500)); window.__nexxusUI.getState().setSunHour(17.7); });
await persp([-4, 6, -46], [-1, 2.5, -9]); await shot("13-dusk-entrance", 5000);
// Interior close-ups (room dressing).
await p.evaluate(() => { const s = window.__nexxusUI.getState(); s.setLightMode?.("day"); s.setFloor(1); });
await iso(80, [-1, 0, 4.25]); await shot("14-L1-lounge", 12000);
await iso(80, [-1, 0, -5.75]); await shot("15-L1-reception");
await p.evaluate(() => window.__nexxusUI.getState().setFloor(2)); await iso(80, [9, 0, -5.75]); await shot("16-L2-server", 12000);
await p.evaluate(() => window.__nexxusUI.getState().setFloor(3)); await iso(80, [-9.5, 0, -5.75]); await shot("17-L3-executive", 12000);
const perf = await p.evaluate(() => window.__nexxusPerf ?? null);
console.log("perf", JSON.stringify(perf)); console.log("errors", errs.length, JSON.stringify(errs.slice(0, 6)));
await b.close();
