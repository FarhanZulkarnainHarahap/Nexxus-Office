/**
 * Deterministic company command parser (phase 99): Indonesian + English movement / attendance
 * commands → structured actions, without any LLM call. Unrecognised text returns null so the caller
 * can fall back to a normal chat / task.
 */
export type CommandAction = "recall_office" | "return_workstations" | "meeting" | "break" | "resume" | "move_to" | "end_shift";
export type ParsedCommand = { action: CommandAction; everyone: boolean; employeeIds: string[]; roomId: string | null; matched: string };

type Emp = { id: string; name: string; role: { key: string; title: string } };
type RoomRef = { id: string; name: string; kind: string };

/** Role aliases (lowercase) → role keys. */
const ROLE_ALIASES: [RegExp, string][] = [
  [/\b(executive assistant|asisten eksekutif|ea)\b/, "ceo"],
  [/\b(project manager|manajer proyek|pm)\b/, "project-manager"],
  [/\b(full ?stack programmer|programmer|developer|pemrogram)\b/, "programmer"],
  [/\b(ui\/?ux designer|ui ?ux|designer ui|desainer ui)\b/, "designer"],
  [/\b(data entry( specialist)?)\b/, "data-entry"],
  [/\b(researcher|peneliti|riset)\b/, "researcher"],
  [/\b(qa( engineer)?|quality assurance|penguji)\b/, "qa"],
  [/\b(interior designer|desainer interior)\b/, "interior-designer"],
  [/\b(administrative assistant|admin(istrasi)?|asisten administrasi)\b/, "admin"],
];

const EVERYONE = /(@everyone|\bsemua( karyawan| orang| tim)?\b|\beveryone\b|\ball( employees| staff)?\b|\bseluruh( karyawan)?\b)/;

const ACTIONS: [CommandAction, RegExp][] = [
  ["end_shift", /\b(pulang|selesai kerja|akhiri (shift|kerja)|end (the )?(shift|work(day)?)|go home|clock out)\b/],
  ["resume", /\b(kembali bekerja|lanjut(kan)? (kerja|bekerja)|resume (work|schedule)|back to work|jadwal (otomatis|normal))\b/],
  ["return_workstations", /\b((kembali|balik) (ke )?(meja|workstation)|return to (their |your )?(workstations?|desks?)|go back to (their |your )?desks?)\b/],
  ["meeting", /\b(meeting|rapat|ruang rapat|company meeting)\b/],
  ["break", /\b(istirahat|take a break|break time|rehat)\b/],
  ["recall_office", /\b((datang|masuk|hadir|kumpul) (ke )?kantor|report to the office|come to the office|(call|recall) (everyone|all)|mulai (kerja|bekerja)|start work(ing)?|masuk kantor)\b/],
  ["move_to", /\b(datang ke|pergi ke|ke ruang(an)?|go to|come to)\b/],
];

const norm = (s: string) => s.toLowerCase().replace(/[.,!?;:"“”]/g, " ").replace(/\s+/g, " ").trim();

export function parseCommand(text: string, employees: Emp[], rooms: RoomRef[]): ParsedCommand | null {
  const t = norm(text);
  if (!t) return null;
  const hit = ACTIONS.find(([, re]) => re.test(t));
  if (!hit) return null;
  let [action] = hit;

  // targets: names (full or first name), @mentions, roles, everyone
  const ids = new Set<string>();
  for (const e of employees) {
    const full = e.name.toLowerCase();
    const first = full.split(" ")[0]!;
    if (first.length >= 3 && new RegExp(`(^|[\\s@])${escape(first)}(\\b|$)`).test(t)) ids.add(e.id);
    else if (t.includes(full)) ids.add(e.id);
  }
  for (const [re, key] of ROLE_ALIASES) if (re.test(t)) for (const e of employees) if (e.role.key === key) ids.add(e.id);
  const everyone = EVERYONE.test(t) || ids.size === 0;

  // destination room for meeting / move_to
  let roomId: string | null = null;
  const named = [...rooms].sort((a, b) => b.name.length - a.name.length).find((r) => t.includes(r.name.toLowerCase()));
  if (named) roomId = named.id;
  else if (/\b(ruang(an)? ceo|ceo('s)? office|kantor ceo|ruang direktur)\b/.test(t)) roomId = rooms.find((r) => r.kind === "executive")?.id ?? null;
  else if (action === "meeting" || /\b(ruang meeting|meeting room|ruang rapat)\b/.test(t)) roomId = rooms.find((r) => r.kind === "meeting")?.id ?? null;
  if (action === "move_to" && roomId && rooms.find((r) => r.id === roomId)?.kind === "meeting") action = "meeting";
  if (action === "move_to" && !roomId) {
    // "datang ke kantor" style phrasing without a known room is a recall
    if (/kantor|office/.test(t)) action = "recall_office";
    else return null;
  }
  return { action, everyone, employeeIds: [...ids], roomId, matched: hit[1].source };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
