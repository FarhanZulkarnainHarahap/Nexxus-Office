import "./setup-env.js";
import { describe, expect, it } from "vitest";
import { footprint, insideFloor } from "../src/modules/office/office.service.js";
import { workingActivity } from "../src/ai/agents/activity-map.js";
import { hashRefreshToken, newRefreshToken, signAccessToken, verifyAccessToken } from "../src/security/tokens.js";
import { OpenAICompatibleProvider } from "../src/ai/providers/openai-compatible.js";

describe("tokens", () => {
  it("round-trips access tokens and rejects tampering", () => {
    const t = signAccessToken({ sub: "u1", cid: "c1", role: "OWNER" });
    expect(verifyAccessToken(t)).toEqual({ sub: "u1", cid: "c1", role: "OWNER" });
    expect(() => verifyAccessToken(t.slice(0, -2) + "xx")).toThrow();
  });
  it("hashes refresh tokens deterministically and never stores them raw", () => {
    const r = newRefreshToken();
    expect(r.length).toBeGreaterThan(50);
    expect(hashRefreshToken(r)).toBe(hashRefreshToken(r));
    expect(hashRefreshToken(r)).not.toContain(r);
  });
});

describe("office geometry", () => {
  it("swaps width/depth for quarter rotations", () => {
    const a = footprint({ x: 0, z: 0, rotationY: 0, scale: 1, width: 2, depth: 1 });
    const b = footprint({ x: 0, z: 0, rotationY: Math.PI / 2, scale: 1, width: 2, depth: 1 });
    expect(a.maxX - a.minX).toBeCloseTo(2);
    expect(b.maxX - b.minX).toBeCloseTo(1);
  });
  it("detects objects outside the floor", () => {
    const floor = { width: 24, depth: 16 };
    expect(insideFloor(footprint({ x: 11, z: 0, rotationY: 0, scale: 1, width: 1.6, depth: 0.8 }), floor)).toBe(true);
    expect(insideFloor(footprint({ x: 11.5, z: 0, rotationY: 0, scale: 1, width: 1.6, depth: 0.8 }), floor)).toBe(false);
  });
});

describe("activity mapping", () => {
  it("maps roles to working animations", () => {
    expect(workingActivity("programmer", "code").activity).toBe("typing");
    expect(workingActivity("researcher", "research").activity).toBe("reading");
    expect(workingActivity("project-manager", "general").activity).toBe("meeting");
  });
});

describe("AI provider", () => {
  it("reports not_configured instead of pretending", async () => {
    const p = new OpenAICompatibleProvider({ id: "x", name: "x", baseUrl: "", apiKey: "", defaultModel: "", timeoutMs: 1000 });
    expect(p.configured()).toBe(false);
    await expect(p.chat({ messages: [{ role: "user", content: "hi" }] })).rejects.toMatchObject({ code: "not_configured", retryable: false });
  });
  it("normalises connection failures as retryable upstream errors", async () => {
    const p = new OpenAICompatibleProvider({ id: "x", name: "x", baseUrl: "http://127.0.0.1:9/v1", apiKey: "k", defaultModel: "m", timeoutMs: 2000 });
    await expect(p.chat({ messages: [{ role: "user", content: "hi" }] })).rejects.toMatchObject({ retryable: true });
  });
});

describe("OpenAPI document", () => {
  it("documents every registered Express route", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { OPENAPI_ROUTES } = await import("../src/modules/health/openapi.js");
    const mounts = Object.fromEntries(
      [...fs.readFileSync(path.join(__dirname, "../src/routes/index.ts"), "utf8").matchAll(/apiRouter\.use\("([^"]+)", (\w+)\)/g)].map((m) => [m[2], m[1]]),
    );
    const dir = path.join(__dirname, "../src/modules");
    const missing: string[] = [];
    let scanned = 0;
    for (const mod of fs.readdirSync(dir)) {
      for (const f of fs.readdirSync(path.join(dir, mod)).filter((x: string) => x.endsWith(".routes.ts"))) {
        const src = fs.readFileSync(path.join(dir, mod, f), "utf8");
        for (const m of src.matchAll(/(\w+Router)\.(get|post|patch|put|delete)\(\s*"([^"]+)"/g)) {
          const [, router = "", method = "", route = ""] = m;
          const full = `${mounts[router] ?? ""}${route === "/" ? "" : route}`.replace(/:(\w+)/g, "{$1}") || "/";
          scanned++;
          const ops = (OPENAPI_ROUTES as Record<string, Record<string, unknown>>)[full];
          if (!ops?.[method]) missing.push(`${method.toUpperCase()} ${full}`);
        }
      }
    }
    expect(scanned).toBeGreaterThan(80);
    expect(missing).toEqual([]);
  });
});

describe("ZIP inspection limits", () => {
  it("reads a capped prefix of a highly compressed entry without inflating it fully", async () => {
    const JSZip = (await import("jszip")).default;
    const { readZipEntryCapped } = await import("../src/ai/tools/index.js");
    const zip = new JSZip();
    zip.file("bomb.txt", Buffer.alloc(64 * 1024 * 1024, 0x61), { compression: "DEFLATE" }); // 64 MB of "a"
    const packed = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    expect(packed.length).toBeLessThan(1024 * 1024);
    const loaded = await JSZip.loadAsync(packed);
    const before = process.memoryUsage().rss;
    const t0 = Date.now();
    const text = await readZipEntryCapped(loaded.file("bomb.txt")!, 20_000);
    expect(text.length).toBe(20_000);
    expect(Date.now() - t0).toBeLessThan(2000);
    // full inflation of this entry costs ~+140 MB RSS; the capped read stays near zero
    expect(process.memoryUsage().rss - before).toBeLessThan(48 * 1024 * 1024);
  });
});

describe("simulation clock override", () => {
  it("parses HH:MM in development and is ignored in production", async () => {
    const { simulationClockOverride } = await import("../src/simulation/routine.js");
    expect(simulationClockOverride({ NODE_ENV: "development", SIMULATION_CLOCK: "10:30" })).toBe(630);
    expect(simulationClockOverride({ NODE_ENV: "development", SIMULATION_CLOCK: "25:00" })).toBeNull();
    expect(simulationClockOverride({ NODE_ENV: "development" })).toBeNull();
    expect(simulationClockOverride({ NODE_ENV: "production", SIMULATION_CLOCK: "10:30" })).toBeNull();
  });
});

describe('daily-life admission policy',()=>{
 it('requires explicit per-employee prayer opt-in',async()=>{
  const {admitActivity}=await import('../src/simulation/policy.js');
  const slot={from:'12:00',to:'12:30',activity:'pray' as const,label:'Prayer',status:'ON_BREAK' as const};
  expect(admitActivity(slot,'a',{},{}).activity).toBe('desk');
  expect(admitActivity(slot,'a',{prayerEmployeeIds:['b']},{}).activity).toBe('desk');
  expect(admitActivity(slot,'a',{prayerEmployeeIds:['a']},{}).activity).toBe('pray');
 });
 it('enforces ordinary break and dining limits while allowing explicit meeting slots',async()=>{
  const {admitActivity}=await import('../src/simulation/policy.js');
  const slot={from:'',to:'',activity:'coffee' as const,label:'Coffee',status:'ON_BREAK' as const};
  expect(admitActivity(slot,'a',{}, {coffee:1,rest:1}).activity).toBe('desk');
  expect(admitActivity({...slot,activity:'lunch'},'a',{}, {lunch:3}).activity).toBe('desk');
  expect(admitActivity({...slot,activity:'meeting'},'a',{}, {coffee:2}).activity).toBe('meeting');
  expect(admitActivity(slot,'a',{maxBreaks:0},{}).activity).toBe('desk');
 });
 it('gives deterministic, differing schedule offsets within six minutes',async()=>{
  const {scheduleOffset}=await import('../src/simulation/policy.js');
  const offsets=Array.from({length:20},(_,i)=>scheduleOffset(`employee-${i}`));
  expect(new Set(offsets).size).toBeGreaterThan(3);
  expect(offsets.every(n=>Math.abs(n)<=6)).toBe(true);
  expect(scheduleOffset('employee-1')).toBe(scheduleOffset('employee-1'));
 });
});
