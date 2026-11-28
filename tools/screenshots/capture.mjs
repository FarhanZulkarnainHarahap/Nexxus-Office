#!/usr/bin/env node
/**
 * Visual capture + performance measurement for the Nexxus office (headless Chromium via Playwright).
 *
 *   node tools/screenshots/capture.mjs --out docs/screenshots/phase4 --size 1920x1080 overview floor2 night build ...
 *
 * Scenarios: overview, floor1-3, night, build, place, closeup:<x>,<z>,<level>[,<zoom>[,<label>]],
 *   employee:<name>,<zoom>[,<label>], page:/path[,label[,waitMs]], perf, perfchars:<level>, perfstage
 * Requires the web app (BASE, default http://localhost:3000) and API running, plus the dev seed user.
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const out = opt("out", "screenshots");
const [W, H] = opt("size", "1920x1080").split("x").map(Number);
const base = opt("base", process.env.BASE ?? "http://localhost:3000");
const prefix = opt("prefix", "");
const office = opt("office", "");
const scenarios = args.length ? args : ["overview"];
fs.mkdirSync(out, { recursive: true });

const libs = path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu");
const exe = path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome");
const browser = await chromium.launch({
  executablePath: exe,
  env: { ...process.env, LD_LIBRARY_PATH: libs },
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));

await page.goto(`${base}/login`);
await page.fill("#email", "dev@nexxus.local");
await page.fill("#password", "nexxus-dev-password");
await page.click("button[type=submit]");
await page.waitForURL(`${base}/`);
await page.waitForSelector("canvas", { timeout: 60000 });
const ui = (fn, a) => page.evaluate(([f, x]) => (window.__nexxusUI ? new Function("s", "a", f)(window.__nexxusUI.getState(), x) : null), [fn, a]);
const legacy = !(await page.evaluate(() => Boolean(window.__nexxusUI)));
const tab = async (lvl) => { if (legacy) await page.getByRole("tab", { name: `L${lvl}` }).click(); };
if (office) {
  await page.waitForTimeout(2000);
  await page.selectOption("#office-select", { label: office });
}
await page.waitForTimeout(12000);
// First load under SwiftShader compiles shaders and decodes textures for a long time; wait until the
// renderer has produced two perf samples (PerfProbe) so the first screenshot is not a half-loaded frame.
for (let i = 0; i < 2; i++) {
  await page.evaluate(() => (window.__nexxusPerf = null));
  await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 180000, polling: 1000 }).catch(() => undefined);
}

const shot = async (name) => {
  const file = path.join(out, `${prefix}${name}-${W}x${H}.png`);
  // animations: "disabled" finishes CSS transitions first (under SwiftShader they stall and lag the DOM state)
  await page.screenshot({ path: file, timeout: 180000, animations: "disabled" });
  console.log("saved", file);
};
const reset = async () => {
  await ui("s.setBuildMode(false); s.startPlacing(null); s.selectObject(null); s.selectEmployee(null); if (s.night) s.toggleNight(); s.camera('reset'); window.__nexxusUI.setState({ dock: ['employees'] })");
  await page.waitForTimeout(1500);
};

for (const sc of scenarios) {
  if (!sc.startsWith("page:")) {
    if (new URL(page.url()).pathname !== "/") {
      await page.evaluate(() => window.next?.router?.push?.("/"));
      await page.waitForTimeout(8000);
    }
    await reset();
  }
  if (sc === "overview" || /^floor\d$/.test(sc)) {
    const lvl = sc === "overview" ? 1 : +sc.slice(5);
    await ui("s.setFloor(a)", lvl);
    await tab(lvl);
    await page.waitForTimeout(7000);
    await shot(sc === "overview" ? "floor1" : sc);
  } else if (sc === "night") {
    for (const lvl of [1, 2, 3]) {
      await ui("s.setFloor(a); if (!s.night) s.toggleNight()", lvl);
      if (legacy) { await tab(lvl); if (lvl === 1) await page.getByTitle("Night mode").click(); }
      await page.waitForTimeout(6000);
      await shot(`night-floor${lvl}`);
    }
  } else if (sc === "build") {
    await ui("s.setFloor(1); s.setBuildMode(true)");
    await page.waitForTimeout(4000);
    await shot("build-mode");
  } else if (sc === "place") {
    await ui("s.setFloor(1); s.startPlacing('sofa-modern')");
    const box = await page.locator("canvas").first().boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55, { steps: 6 });
    await page.waitForTimeout(3000);
    await shot("placement-valid-or-invalid-a");
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.42, { steps: 6 });
    await page.waitForTimeout(2000);
    await shot("placement-valid-or-invalid-b");
  } else if (sc.startsWith("closeup:")) {
    const [x, z, lvl, zoom = "90", label = ""] = sc.slice(8).split(",");
    await ui("s.setFloor(+a[2])", [x, z, lvl]);
    await page.waitForTimeout(3000);
    await ui("s.camera('focus', [+a[0], 0, +a[1]], +a[3])", [x, z, lvl, zoom]);
    await page.waitForTimeout(6000);
    await shot(`closeup-${label || `${x}_${z}_L${lvl}`}`);
  } else if (sc.startsWith("employee:")) {
    // employee:<name substring>,<zoom>[,<label>] — select the employee (switches floor + focuses) then zoom in
    const [name, zoom = "260", label = ""] = sc.slice(9).split(",");
    await page.getByRole("button", { name: new RegExp(name) }).first().click();
    await page.waitForTimeout(5000);
    await ui("const t = s.cameraCommand && s.cameraCommand.target; if (t) s.camera('focus', t, +a)", zoom);
    await page.waitForTimeout(7000);
    await shot(`employee-${label || name.replace(/\W+/g, "_")}`);
  } else if (sc.startsWith("page:")) {
    // page:/path[,label[,waitMs]] — client-side navigation keeps the in-memory session
    const [p, label = p.replace(/\W+/g, "_").replace(/^_|_$/g, "") || "home", wait = "6000"] = sc.slice(5).split(",");
    const pushed = await page.evaluate((href) => { if (window.next?.router?.push) { window.next.router.push(href); return true; } return false; }, p);
    if (!pushed) await page.goto(base + p);
    await page.waitForURL(`**${p}`, { timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(+wait);
    await shot(`page-${label}`);
  } else if (sc.startsWith("dock:")) {
    // dock:<id+id|none>[,label] — open exactly these dashboard panels (ids: employees activity projects tasks ai build)
    const [ids, label = ""] = sc.slice(5).split(",");
    const list = ids === "none" ? [] : ids.split("+");
    await ui("window.__nexxusUI.setState({ dock: a })", list);
    await page.waitForTimeout(6000);
    await shot(`dock-${label || ids.replace(/\+/g, "-")}`);
  } else if (sc.startsWith("perfchars:")) {
    // perfchars:<level> — renderer cost with 0, 1 and all characters on that floor (diagnostic limit)
    const lvl = +sc.slice(10);
    const results = {};
    const sample = async () => {
      await page.evaluate(() => (window.__nexxusPerf = null));
      await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 120000, polling: 1000 });
      await page.evaluate(() => (window.__nexxusPerf = null));
      await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 120000, polling: 1000 });
      return page.evaluate(() => window.__nexxusPerf);
    };
    for (const g of ["low", "high"]) {
      for (const limit of [0, 1, null]) {
        await ui("s.setGraphics(a[0]); s.setFloor(a[1]); window.__nexxusUI.setState({ characterLimit: a[2] })", [g, lvl, limit]);
        await page.waitForTimeout(4000);
        results[`${g}/${limit ?? "all"}`] = await sample();
      }
    }
    await ui("s.setGraphics('high'); window.__nexxusUI.setState({ characterLimit: null })");
    fs.writeFileSync(path.join(out, `${prefix}perfchars-L${lvl}-${W}x${H}.json`), JSON.stringify(results, null, 2));
    console.log("perfchars", JSON.stringify(results));
  } else if (sc === "perfstage") {
    // Character-only canvas: the /employees lineup renders all nine characters at once.
    await page.evaluate(() => window.next?.router?.push?.("/employees"));
    await page.waitForTimeout(15000);
    await page.evaluate(() => (window.__nexxusPerf = null));
    await page.waitForFunction(() => window.__nexxusPerf && window.__nexxusPerf.characters > 0, null, { timeout: 180000, polling: 1000 });
    await page.evaluate(() => (window.__nexxusPerf = null));
    await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 120000, polling: 1000 });
    const r = await page.evaluate(() => window.__nexxusPerf);
    fs.writeFileSync(path.join(out, `${prefix}perfstage-${W}x${H}.json`), JSON.stringify(r, null, 2));
    console.log("perfstage", JSON.stringify(r));
  } else if (sc === "perf") {
    const results = {};
    for (const g of ["low", "medium", "high", "ultra"]) {
      await ui("s.setGraphics(a); s.setFloor(1)", g);
      await page.evaluate(() => (window.__nexxusPerf = null));
      await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 120000, polling: 1000 });
      await page.evaluate(() => (window.__nexxusPerf = null));
      await page.waitForFunction(() => window.__nexxusPerf, null, { timeout: 120000, polling: 1000 });
      results[g] = await page.evaluate(() => window.__nexxusPerf);
    }
    fs.writeFileSync(path.join(out, `${prefix}perf-${W}x${H}.json`), JSON.stringify(results, null, 2));
    console.log("perf", JSON.stringify(results));
    await ui("s.setGraphics('high')");
  }
}
console.log(errors.length ? `page errors:\n${[...new Set(errors)].join("\n")}` : "no page errors");
await browser.close();
