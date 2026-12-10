/**
 * Day–night model: lighting, sky and "lights on" state as a pure function of the local hour (0–24).
 * Sunrise ≈ 06:00, sunset ≈ 18:00 (Jakarta is near the equator, so this barely changes over the year).
 */
import * as THREE from "three";

export type Daylight = {
  hour: number;
  /** 0 = deep night … 1 = full day. */
  day: number;
  /** Lamps, lit windows and signage glow. */
  night: boolean;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  skyTop: string;
  skyHorizon: string;
  fog: string;
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const c1 = new THREE.Color(), c2 = new THREE.Color();
const mix = (a: string, b: string, t: number) => "#" + c1.set(a).lerp(c2.set(b), Math.min(1, Math.max(0, t))).getHexString();

export function daylight(hourIn: number): Daylight {
  const hour = ((Number.isFinite(hourIn) ? hourIn : 12) % 24 + 24) % 24;
  const angle = ((hour - 6) / 12) * Math.PI; // 0 at sunrise, π/2 at noon, π at sunset
  const elev = Math.sin(angle);
  const day = smooth(-0.12, 0.28, elev);
  const golden = day > 0 && day < 1 ? 1 - smooth(0.05, 0.45, elev) : 0; // warm light low in the sky
  const sunUp = elev > -0.05;
  // East (+x) in the morning → west (−x) in the evening; the moon stands high and cool at night.
  const sunPosition: [number, number, number] = sunUp ? [Math.cos(angle) * 26, 8 + Math.max(0, elev) * 20, 10] : [-14, 22, 10];
  const sunColor = sunUp ? mix("#fff0dc", "#ffb066", golden) : "#8ea6ff";
  const sunIntensity = sunUp ? 0.35 + 1.95 * day : 0.25;
  return {
    hour, day, night: day < 0.4,
    sunPosition, sunColor, sunIntensity,
    hemiSky: mix(mix("#3d3470", "#f4f0ff", day), "#ffd9b8", golden * 0.5),
    hemiGround: mix("#1a1430", "#6b5f80", day),
    hemiIntensity: 0.35 + 0.8 * day,
    skyTop: mix("#0b1026", "#7fb3dd", day),
    skyHorizon: mix(mix("#2a2f52", "#e4eef2", day), "#ffb27a", golden * 0.8),
    fog: mix(mix("#1d2240", "#d9e6ec", day), "#f0c9a8", golden * 0.6),
  };
}

/** Local hour (fractional) of an instant in an IANA timezone; falls back to the browser's zone. */
export function localHour(at: Date, timeZone?: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(at);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? NaN), m = Number(parts.find((p) => p.type === "minute")?.value ?? NaN);
    if (Number.isFinite(h) && Number.isFinite(m)) return h + m / 60;
  } catch {
    /* unknown timezone → browser local time */
  }
  return at.getHours() + at.getMinutes() / 60;
}

/** Fixed hours used when the owner pins the lighting instead of following the clock. */
export const PINNED_HOUR = { day: 13, night: 22 } as const;
