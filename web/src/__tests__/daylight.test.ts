import { describe, it, expect } from "vitest";
import { daylight, localHour, PINNED_HOUR } from "@/three/world/daylight";

describe("daylight", () => {
  it("is full day at noon and night at midnight", () => {
    expect(daylight(12).day).toBeCloseTo(1);
    expect(daylight(12).night).toBe(false);
    expect(daylight(0).day).toBe(0);
    expect(daylight(0).night).toBe(true);
    expect(daylight(PINNED_HOUR.day).night).toBe(false);
    expect(daylight(PINNED_HOUR.night).night).toBe(true);
  });

  it("transitions smoothly through dusk and dawn without jumps", () => {
    let prev = daylight(0).day;
    for (let h = 0.05; h <= 24; h += 0.05) {
      const d = daylight(h).day;
      expect(Math.abs(d - prev)).toBeLessThan(0.05);
      prev = d;
    }
    // Lights come on in the evening and go off in the morning.
    expect(daylight(17).night).toBe(false);
    expect(daylight(19).night).toBe(true);
    expect(daylight(5).night).toBe(true);
    expect(daylight(7.5).night).toBe(false);
  });

  it("puts the sun in the east in the morning and the west in the evening, warm near the horizon", () => {
    expect(daylight(8).sunPosition[0]).toBeGreaterThan(0);
    expect(daylight(16).sunPosition[0]).toBeLessThan(0);
    expect(daylight(12).sunPosition[1]).toBeGreaterThan(daylight(7).sunPosition[1]);
    expect(daylight(6.6).sunColor).not.toBe(daylight(12).sunColor);
  });

  it("wraps and sanitises hours", () => {
    expect(daylight(36)).toEqual(daylight(12));
    expect(daylight(-2)).toEqual(daylight(22));
    expect(daylight(NaN).hour).toBe(12);
  });

  it("reads the local hour in a timezone", () => {
    const at = new Date("2026-12-09T05:30:00Z");
    expect(localHour(at, "Asia/Jakarta")).toBeCloseTo(12.5);
    expect(localHour(at, "UTC")).toBeCloseTo(5.5);
    expect(localHour(at, "Not/AZone")).toBeGreaterThanOrEqual(0);
  });
});
