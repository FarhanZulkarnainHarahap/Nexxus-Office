/**
 * Character interaction runtime (master prompt §12–14, §25): drag state shared with the frame loop
 * (kept outside React so pointer moves never re-render), plus predefined, personality-specific
 * reaction lines with cooldowns. No LLM requests are made for these reactions.
 */
import * as THREE from "three";

/** Mutable drag state read by the dragged character every frame. */
export const drag = {
  id: null as string | null,
  /** Floor-local target point (x, z) under the pointer. */
  point: new THREE.Vector2(),
  pointerId: -1,
};

export const DRAG = {
  /** Hold this long (ms) without moving to pick a character up. */
  holdMs: 220,
  /** Or move this far (px) while pressed. */
  thresholdPx: 6,
  /** Lift above the floor while held (m). */
  lift: 0.38,
  /** Spring stiffness / damping for the follow motion. */
  stiffness: 70,
  damping: 11,
};

type Moment = "pickup" | "release" | "move" | "follow";
type Lines = Record<Moment, { en: string[]; id: string[] }>;

const generic: Lines = {
  pickup: { en: ["Hey! What are you doing?", "Please put me down.", "Whoa—!"], id: ["Eh! Mau apa?", "Turunkan saya, dong.", "Waduh—!"] },
  release: { en: ["Phew. Okay.", "I was working on something.", "Let me get back to work."], id: ["Fiuh. Oke.", "Saya lagi mengerjakan sesuatu.", "Saya kembali kerja, ya."] },
  move: { en: ["On my way.", "Where are we going?"], id: ["Siap, menuju ke sana.", "Kita mau ke mana?"] },
  follow: { en: ["Alright, I'll follow you."], id: ["Baik, saya ikut."] },
};

/** Personality variations (§14), keyed by employee role key. */
const byRole: Partial<Record<string, Partial<Lines>>> = {
  ceo: { pickup: { en: ["Steady… let's keep this professional."], id: ["Tenang… tetap profesional, ya."] }, release: { en: ["Right. Adjusting my tie."], id: ["Baik. Saya rapikan dasi dulu."] } },
  "project-manager": { pickup: { en: ["Excuse me?! I have a schedule to keep."], id: ["Permisi?! Jadwal saya padat, lho."] }, release: { en: ["…Let me fix my blazer."], id: ["…Saya rapikan blazer dulu."] } },
  programmer: { pickup: { en: ["Wait—my build is still running!"], id: ["Eh—build saya masih jalan!"] }, release: { en: ["Okay… where are my headphones?"], id: ["Oke… headphone saya mana?"] } },
  designer: { pickup: { en: ["Eek! Careful with the hair!"], id: ["Aduh! Hati-hati rambutku!"] }, release: { en: ["That was… dramatic."], id: ["Itu tadi… dramatis."] } },
  "data-entry": { pickup: { en: ["W-wait, I'm in the middle of a row!"], id: ["E-eh, saya lagi di tengah baris data!"] }, release: { en: ["Let me straighten my batik."], id: ["Saya rapikan batik dulu."] } },
  researcher: { pickup: { en: ["Interesting… but unnecessary."], id: ["Menarik… tapi tidak perlu."] }, release: { en: ["Hm. Back to the sources."], id: ["Hm. Kembali ke sumber."] } },
  qa: { pickup: { en: ["Not in the test plan!"], id: ["Ini tidak ada di test plan!"] }, release: { en: ["Checking surroundings… fine."], id: ["Cek sekeliling… aman."] } },
  "interior-designer": { pickup: { en: ["Mind the posture, please."], id: ["Tolong jaga postur saya."] }, release: { en: ["Hairpin's still in place. Good."], id: ["Tusuk kondenya masih aman. Bagus."] } },
  admin: { pickup: { en: ["Ah! S-sorry, boss!"], id: ["Ah! M-maaf, Pak!"] }, release: { en: ["Straightening my tie… okay."], id: ["Rapikan dasi… oke."] } },
};

const lastSaid = new Map<string, number>();
const COOLDOWN_MS = 3500;

/** A reaction line for this moment, or null while on cooldown. */
export function reactionLine(employeeId: string, roleKey: string, moment: Moment): string | null {
  const now = performance.now();
  if ((lastSaid.get(employeeId) ?? 0) + COOLDOWN_MS > now) return null;
  lastSaid.set(employeeId, now);
  const lang = typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("id") ? "id" : "en";
  const pool = [...(byRole[roleKey]?.[moment]?.[lang] ?? []), ...generic[moment][lang]];
  return pool[Math.floor(Math.random() * pool.length)] ?? null;
}
