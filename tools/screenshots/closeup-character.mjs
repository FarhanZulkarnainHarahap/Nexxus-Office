// Close-up of specific characters (interaction/IK verification, prompt §20–21).
// Usage: node tools/screenshots/closeup-character.mjs <outDir> <level>:<nameSubstring>:<zoom>[:<label>] ...
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const [OUT, ...shots] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"), env: { ...process.env, LD_LIBRARY_PATH: path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu") }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
await p.goto("http://localhost:3000/login"); await p.fill("#email", "dev@nexxus.local"); await p.fill("#password", "nexxus-dev-password"); await p.click("button[type=submit]");
await p.waitForURL("http://localhost:3000/"); await p.waitForTimeout(20000);
await p.evaluate(() => window.__nexxusUI.setState({ dock: [] }));
for (const spec of shots) {
  const [level, name, zoom = "300", label = name] = spec.split(":");
  await p.evaluate((l) => window.__nexxusUI.getState().setFloor(+l), level); await p.waitForTimeout(9000);
  const ok = await p.evaluate(({ n, z }) => {
    const { scene } = window.__nexxusGL; let found = null;
    scene.traverse((o) => { if (o.userData?.employeeId && o.userData.employeeName?.toLowerCase().includes(n.toLowerCase())) found = o; });
    if (!found) return false;
    const v = found.getWorldPosition(found.position.clone());
    window.__nexxusUI.getState().camera("focus", [v.x, 0, v.z], +z);
    return true;
  }, { n: name, z: zoom });
  if (!ok) { console.log("not found on this floor:", name); continue; }
  await p.waitForTimeout(9000);
  await p.screenshot({ path: path.join(OUT, `${label}.png`), timeout: 180000, animations: "disabled" });
  console.log("saved", label);
}
console.log(errs.length ? "errors: " + errs.join(" | ") : "no page errors");
await b.close();
