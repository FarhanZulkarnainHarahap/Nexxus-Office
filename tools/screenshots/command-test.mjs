// Phase 95–117 browser check: schedule change → off duty; recall via Group Chat → characters walk in from
// the elevator → per-employee COMPLETED only after the rendering client reports arrival; then the original
// schedule is restored. Usage: node tools/screenshots/command-test.mjs <outDir>
import { chromium } from "playwright-core";
import os from "node:os"; import path from "node:path"; import fs from "node:fs";
const OUT = process.argv[2] ?? "screenshots/commands"; fs.mkdirSync(OUT, { recursive: true });
const API = "http://localhost:4000/api/v1";
const login = await (await fetch(`${API}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "dev@nexxus.local", password: "nexxus-dev-password" }) })).json();
const H = { "content-type": "application/json", authorization: `Bearer ${login.accessToken}` };
const call = async (m, p, body) => (await fetch(API + p, { method: m, headers: H, body: body ? JSON.stringify(body) : undefined })).json();
const original = (await call("GET", "/company")).settings;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const b = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"), env: { ...process.env, LD_LIBRARY_PATH: path.join(os.homedir(), ".cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu") }, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
const shot = (n) => p.screenshot({ path: path.join(OUT, n + ".png"), timeout: 180000, animations: "disabled" });
try {
  // off-duty window: a 1-hour shift 6 hours from now (Jakarta)
  const clock = await call("GET", "/world/clock");
  const m = (clock.simulatedMinute + 360) % 1440; const hh = (x) => `${String(Math.floor(x / 60) % 24).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
  await call("PATCH", "/company", { settings: { workdayStart: hh(m), workdayEnd: hh(m + 60) } });
  await call("POST", "/commands", { action: "resume", source: "api" });
  const emps = await call("GET", "/employees");
  const list = emps.items ?? emps;
  log("after off-duty schedule:", list.map((e) => `${e.name.split(" ")[0]}:${e.state?.status}`).join(" "));
  await p.goto("http://localhost:3000/login"); await p.fill("#email", "dev@nexxus.local"); await p.fill("#password", "nexxus-dev-password"); await p.click("button[type=submit]");
  await p.waitForURL("http://localhost:3000/"); await p.waitForTimeout(15000);
  await p.goto("http://localhost:3000/schedule"); await p.waitForTimeout(4000); await shot("01-schedule-off-duty");
  await p.goto("http://localhost:3000/chat"); await p.waitForTimeout(4000);
  await p.fill("input[aria-label=Message]", "Semua karyawan datang ke kantor sekarang"); await p.click("button[aria-label=Send]");
  await p.waitForTimeout(4000); await shot("02-chat-recall-dispatched");
  let cmd = (await call("GET", "/commands"))[0];
  log("command", cmd.action, cmd.status, cmd.employees.map((r) => `${r.employee.name.split(" ")[0]}:${r.status}`).join(" "));
  await p.goto("http://localhost:3000/"); await p.waitForTimeout(15000);
  await p.evaluate(() => { window.__nexxusUI.setState({ dock: [] }); window.__nexxusUI.getState().setGraphics("low"); });
  const floors = await p.evaluate(() => [...new Set([1, 2, 3, 4])]);
  for (let round = 0; round < 4; round++) {
    for (const f of floors) {
      await p.evaluate((f) => window.__nexxusUI.getState().setFloor(f), f);
      await p.waitForTimeout(25000);
      if (round === 0 && f === 2) await shot("03-office-walking-in");
    }
    cmd = await call("GET", `/commands/${cmd.id}`);
    log(`round ${round}:`, cmd.status, cmd.employees.map((r) => `${r.employee.name.split(" ")[0]}:${r.status}`).join(" "));
    if (cmd.status !== "IN_PROGRESS") break;
  }
  await p.evaluate(() => window.__nexxusUI.getState().setFloor(2)); await p.waitForTimeout(8000); await shot("04-office-arrived");
  await p.goto("http://localhost:3000/chat"); await p.waitForTimeout(4000); await shot("05-chat-completed");
  // meeting command (seat reservation) — only verify dispatch/blocked honestly
  const meet = await call("POST", "/commands", { text: "Start the company meeting", source: "api" });
  log("meeting:", meet.command.status, meet.command.employees.map((r) => `${r.employee.name.split(" ")[0]}:${r.status}${r.reason ? `(${r.reason})` : ""}`).join(" "));
  await p.goto("http://localhost:3000/"); await p.waitForTimeout(12000);
  await p.evaluate(() => { window.__nexxusUI.setState({ dock: [] }); window.__nexxusUI.getState().setGraphics("low"); });
  const mf = await p.evaluate(() => 0);
  for (const f of floors) { await p.evaluate((f) => window.__nexxusUI.getState().setFloor(f), f); await p.waitForTimeout(30000); }
  const meet2 = await call("GET", `/commands/${meet.command.id}`);
  log("meeting after viewing floors:", meet2.status, meet2.employees.map((r) => `${r.employee.name.split(" ")[0]}:${r.status}`).join(" "));
  for (const f of floors) { await p.evaluate((f) => window.__nexxusUI.getState().setFloor(f), f); await p.waitForTimeout(2000); if ((await p.evaluate(() => document.title)) && f) await shot(`06-meeting-floor${f}`); }
} finally {
  await call("PATCH", "/company", { settings: { workdayStart: original.workdayStart ?? "08:00", workdayEnd: original.workdayEnd ?? "17:00", ...(original.workingDays ? { workingDays: original.workingDays } : {}) } });
  const r = await call("POST", "/commands", { action: "resume", source: "api" });
  log("restored schedule", original.workdayStart, original.workdayEnd, "resume:", r.command?.status, "pageerrors:", errs.length, errs.slice(0, 3));
  await p.goto("http://localhost:3000/schedule").catch(() => undefined); await p.waitForTimeout(5000); await shot("07-schedule-after-restore").catch(() => undefined);
  await b.close();
}
