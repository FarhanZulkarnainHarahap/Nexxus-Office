/**
 * Interior design planner: turns a renovation request into validated layout options for one room,
 * using ONLY assets that exist in the furniture catalog.
 *
 * Steps: parse request → generate 3 strategies (rows / clusters / perimeter) → place decor →
 * validate bounds, collisions, door clearance and reachability (grid BFS from the door to every
 * seat) → return options with issues. Nothing is applied until the user approves.
 */
type Asset = { id: string; name: string; category: string; width: number; depth: number; height: number; placement: string; collision: unknown };
type Room = { id: string; name: string; kind: string; x: number; z: number; width: number; depth: number; doors: unknown };
export type PlannedObject = { assetId: string; x: number; y: number; z: number; rotationY: number; materials?: Record<string, string> };
export type Option = { title: string; strategy: string; summary: string; objects: PlannedObject[]; seats: number; validation: { ok: boolean; issues: string[] } };

export type Intent = { desks: number; style: "premium" | "futuristic" | "cozy" | "minimal" | "standard"; meeting: boolean; lounge: boolean; plants: boolean; ledAccent: boolean; setup: "computer-setup" | "computer-dual" | "computer-triple"; standing: boolean };

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

/** Rule-based request parsing (used when no AI provider is configured, or as the AI's fallback). */
export function parseIntent(prompt: string, roomKind: string): Intent {
  const p = prompt.toLowerCase();
  const m = p.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:\w+\s+){0,2}(desks?|workstations?|seats?)/);
  const desks = m ? (Number(m[1]) || WORDS[m[1]!] || 4) : roomKind === "meeting" || roomKind === "lounge" ? 0 : 4;
  const style = /futur|sci|neon/.test(p) ? "futuristic" : /premium|luxur|executive/.test(p) ? "premium" : /cozy|warm|relax/.test(p) ? "cozy" : /minimal|clean/.test(p) ? "minimal" : "standard";
  return {
    desks: Math.min(desks, 16),
    style,
    meeting: /meeting|conference|collab/.test(p) || roomKind === "meeting",
    lounge: /lounge|sofa|relax|break/.test(p) || roomKind === "lounge",
    plants: !/no plants/.test(p) && (/plant|green|nature/.test(p) || style !== "minimal"),
    ledAccent: /purple|led|ambient|light/.test(p) || style === "futuristic",
    setup: /triple/.test(p) ? "computer-triple" : /dual|two monitors/.test(p) || style === "futuristic" || style === "premium" ? "computer-dual" : "computer-setup",
    standing: /standing/.test(p),
  };
}

const R = (v: number) => Math.round(v * 1000) / 1000;
const PI = Math.PI;

function workstation(out: PlannedObject[], intent: Intent, x: number, z: number, rot: number) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = (dx: number, dz: number) => [x + dx * c + dz * s, z - dx * s + dz * c] as const;
  const desk = intent.standing ? "desk-standing" : intent.style === "premium" ? "desk-executive" : "desk-standard";
  const h = desk === "desk-standing" ? 1.05 : desk === "desk-executive" ? 0.77 : 0.75;
  out.push({ assetId: desk, x: R(x), y: 0, z: R(z), rotationY: R(rot), materials: intent.style === "futuristic" ? { Oak: "ebony" } : undefined });
  const [mx, mz] = local(0, -0.1);
  out.push({ assetId: intent.setup, x: R(mx), y: h, z: R(mz), rotationY: R(rot) });
  if (!intent.standing) {
    const [cx, cz] = local(0, desk === "desk-executive" ? 0.85 : 0.72);
    out.push({ assetId: intent.style === "premium" ? "chair-conference" : "chair-office", x: R(cx), y: 0, z: R(cz), rotationY: R(rot + PI), materials: intent.style === "futuristic" ? { FabricDark: "nexxus-purple" } : undefined });
  }
}

function deskWidth(intent: Intent) {
  return intent.style === "premium" ? 2.2 : 1.6;
}

function rows(room: Room, intent: Intent): PlannedObject[] {
  const out: PlannedObject[] = [];
  const W = room.width - 1.2, D = room.depth - 1.2;
  const pitchX = deskWidth(intent) + 0.6, pitchZ = 2.6;
  const perRow = Math.max(1, Math.floor(W / pitchX)), nRows = Math.max(1, Math.floor(D / pitchZ));
  let n = 0;
  for (let r = 0; r < nRows && n < intent.desks; r++)
    for (let c = 0; c < perRow && n < intent.desks; c++, n++) {
      const x = room.x - ((perRow - 1) * pitchX) / 2 + c * pitchX;
      const z = room.z - room.depth / 2 + 1.1 + r * pitchZ;
      workstation(out, intent, x, z, 0);
    }
  return out;
}

function clusters(room: Room, intent: Intent): PlannedObject[] {
  const out: PlannedObject[] = [];
  const pitchX = deskWidth(intent) + 0.4;
  const perSide = Math.max(1, Math.floor((room.width - 1.5) / pitchX));
  let n = 0;
  for (let c = 0; c < perSide && n < intent.desks; c++)
    for (const side of [0, 1]) {
      if (n >= intent.desks) break;
      const x = room.x - ((perSide - 1) * pitchX) / 2 + c * pitchX;
      // two desks back-to-back around the room's centre line
      workstation(out, intent, x, room.z + (side ? 0.42 : -0.42), side ? 0 : PI);
      n++;
    }
  return out;
}

function perimeter(room: Room, intent: Intent): PlannedObject[] {
  const out: PlannedObject[] = [];
  const pitch = deskWidth(intent) + 0.5;
  const along = Math.max(1, Math.floor((room.width - 1.2) / pitch));
  let n = 0;
  // back wall (north), desks facing the wall (user towards room centre)
  for (let c = 0; c < along && n < intent.desks; c++, n++) workstation(out, intent, room.x - ((along - 1) * pitch) / 2 + c * pitch, room.z - room.depth / 2 + 0.55, 0);
  const side = Math.max(0, Math.floor((room.depth - 2.6) / pitch));
  // side walls: desk front (+Z local) must face the room centre → west +π/2, east −π/2
  for (let c = 0; c < side && n < intent.desks; c++, n++) workstation(out, intent, room.x - room.width / 2 + 0.45, room.z - room.depth / 2 + 2.2 + c * pitch, PI / 2);
  for (let c = 0; c < side && n < intent.desks; c++, n++) workstation(out, intent, room.x + room.width / 2 - 0.45, room.z - room.depth / 2 + 2.2 + c * pitch, -PI / 2);
  return out;
}

/** Decor is only placed where it fits: tries candidate spots in order, skipping collisions. */
function decor(room: Room, intent: Intent, out: PlannedObject[], assets: Map<string, Asset>) {
  const x0 = room.x - room.width / 2, x1 = room.x + room.width / 2, z0 = room.z - room.depth / 2, z1 = room.z + room.depth / 2;
  const fits = (o: PlannedObject) => {
    const a = assets.get(o.assetId);
    if (!a) return false;
    const b = fp(o, a);
    if (b.minX < x0 || b.maxX > x1 || b.minZ < z0 || b.maxZ > z1) return false;
    const pad = { minX: b.minX - 0.3, maxX: b.maxX + 0.3, minZ: b.minZ - 0.3, maxZ: b.maxZ + 0.3 };
    for (const p of out) {
      const pa = assets.get(p.assetId);
      if (pa && pa.placement === "floor" && overlap(pad, fp(p, pa))) return false;
    }
    for (const [dx, dz] of doorPoints(room)) if (overlap(pad, { minX: dx - 0.55, maxX: dx + 0.55, minZ: dz - 0.55, maxZ: dz + 0.55 })) return false;
    return true;
  };
  const place = (assetId: string, spots: [number, number, number][], y = 0) => {
    const a = assets.get(assetId);
    if (!a) return;
    for (const [x, z, r] of spots) {
      const o = { assetId, x: R(x), y, z: R(z), rotationY: R(r) };
      if (fits(o)) return void out.push(o);
    }
  };
  if (intent.meeting && room.width >= 5) {
    const zt = z1 - 1.6;
    const table = { assetId: "table-meeting", x: R(room.x), y: 0, z: R(zt), rotationY: 0 };
    if (fits(table)) {
      out.push(table);
      for (const dx of [-1.1, 0, 1.1]) {
        out.push({ assetId: "chair-conference", x: R(room.x + dx), y: 0, z: R(zt - 0.9), rotationY: 0 });
        out.push({ assetId: "chair-conference", x: R(room.x + dx), y: 0, z: R(zt + 0.9), rotationY: R(PI) });
      }
    }
  }
  if (intent.lounge) {
    place("sofa-modern", [[x1 - 1.4, z1 - 0.55, PI], [x0 + 1.4, z1 - 0.55, PI]]);
    place("table-coffee-round", [[x1 - 1.4, z1 - 1.75, 0], [x0 + 1.4, z1 - 1.75, 0]]);
  }
  if (intent.plants) {
    const big = intent.style === "premium" ? "planter-tree" : "plant-floor-large";
    place(big, [[x0 + 0.5, z1 - 0.5, 0], [x0 + 0.5, z0 + 0.5, 0], [x1 - 0.5, z0 + 0.5, 0]]);
    place("plant-floor-medium", [[x1 - 0.5, z1 - 0.5, 0], [x1 - 0.5, z0 + 0.5, 0], [x0 + 0.5, z0 + 0.5, 0]]);
  }
  if (intent.style !== "minimal") {
    const lamp = intent.style === "cozy" ? "lamp-floor" : "lamp-floor-arc";
    const w = (assets.get(lamp)?.width ?? 0.5) / 2;
    place(lamp, [[x0 + w + 0.15, z1 - 0.5, 0], [x1 - w - 0.15, z1 - 0.5, 0], [x0 + w + 0.15, z0 + 0.4, 0], [x1 - w - 0.15, z0 + 0.4, 0]]);
  }
  if (intent.ledAccent) {
    out.push({ assetId: "led-strip", x: R(room.x - 1.5), y: 2.5, z: R(z0 + 0.1), rotationY: 0 });
    out.push({ assetId: "led-strip", x: R(room.x + 1.5), y: 2.5, z: R(z0 + 0.1), rotationY: 0 });
  }
}

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
function fp(o: PlannedObject, a: Asset): Box {
  const q = Math.abs(Math.round(o.rotationY / (PI / 2))) % 2 === 1;
  const hw = (q ? a.depth : a.width) / 2, hd = (q ? a.width : a.depth) / 2;
  return { minX: o.x - hw, maxX: o.x + hw, minZ: o.z - hd, maxZ: o.z + hd };
}
const blocks = (a: Asset) => a.placement === "floor" && a.category !== "chairs" && (a.collision as { type?: string })?.type !== "none";
const overlap = (a: Box, b: Box) => a.minX < b.maxX - 0.02 && a.maxX > b.minX + 0.02 && a.minZ < b.maxZ - 0.02 && a.maxZ > b.minZ + 0.02;

type Door = { edge: "north" | "south" | "east" | "west"; at: number; width: number };
function doorPoints(room: Room): [number, number][] {
  const doors = (Array.isArray(room.doors) ? room.doors : []) as Door[];
  return doors.map((d) =>
    d.edge === "north" ? [room.x + d.at, room.z - room.depth / 2 + 0.35] : d.edge === "south" ? [room.x + d.at, room.z + room.depth / 2 - 0.35] : d.edge === "west" ? [room.x - room.width / 2 + 0.35, room.z + d.at] : [room.x + room.width / 2 - 0.35, room.z + d.at],
  );
}

export function validate(room: Room, objects: PlannedObject[], assets: Map<string, Asset>): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const boxes: { o: PlannedObject; a: Asset; b: Box }[] = [];
  for (const o of objects) {
    const a = assets.get(o.assetId);
    if (!a) {
      issues.push(`unknown asset ${o.assetId}`);
      continue;
    }
    const b = fp(o, a);
    if (b.minX < room.x - room.width / 2 - 0.01 || b.maxX > room.x + room.width / 2 + 0.01 || b.minZ < room.z - room.depth / 2 - 0.01 || b.maxZ > room.z + room.depth / 2 + 0.01) issues.push(`${a.name} extends outside the room`);
    boxes.push({ o, a, b });
  }
  const solid = boxes.filter((x) => blocks(x.a));
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) if (overlap(solid[i]!.b, solid[j]!.b)) issues.push(`${solid[i]!.a.name} collides with ${solid[j]!.a.name}`);
  // door clearance: 1 m in front of each door must stay free
  for (const [dx, dz] of doorPoints(room)) {
    const zone = { minX: dx - 0.55, maxX: dx + 0.55, minZ: dz - 0.55, maxZ: dz + 0.55 };
    for (const s of solid) if (overlap(zone, s.b)) issues.push(`${s.a.name} blocks a doorway`);
  }
  // reachability: grid BFS (0.2 m, agent radius 0.22) from the first door to every chair
  const cell = 0.2, cols = Math.ceil(room.width / cell), rws = Math.ceil(room.depth / cell);
  const x0 = room.x - room.width / 2, z0 = room.z - room.depth / 2;
  const blocked = new Uint8Array(cols * rws);
  for (const s of solid) {
    for (let r = 0; r < rws; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + (c + 0.5) * cell, z = z0 + (r + 0.5) * cell;
      if (x > s.b.minX - 0.22 && x < s.b.maxX + 0.22 && z > s.b.minZ - 0.22 && z < s.b.maxZ + 0.22) blocked[r * cols + c] = 1;
    }
  }
  const start = doorPoints(room)[0];
  if (start) {
    const seen = new Uint8Array(cols * rws);
    const q: number[] = [];
    const sc = Math.min(cols - 1, Math.max(0, Math.floor((start[0] - x0) / cell))), sr = Math.min(rws - 1, Math.max(0, Math.floor((start[1] - z0) / cell)));
    q.push(sr * cols + sc);
    seen[sr * cols + sc] = 1;
    while (q.length) {
      const i = q.shift()!;
      const c = i % cols, r = Math.floor(i / cols);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc!, nr = r + dr!;
        const ni = nr * cols + nc;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rws || seen[ni] || blocked[ni]) continue;
        seen[ni] = 1;
        q.push(ni);
      }
    }
    for (const s of boxes.filter((x) => x.a.category === "chairs")) {
      let reach = false;
      for (let dr = -2; dr <= 2 && !reach; dr++) for (let dc = -2; dc <= 2 && !reach; dc++) {
        const c = Math.floor((s.o.x - x0) / cell) + dc, r = Math.floor((s.o.z - z0) / cell) + dr;
        if (c >= 0 && r >= 0 && c < cols && r < rws && seen[r * cols + c]) reach = true;
      }
      if (!reach) issues.push(`${s.a.name} at (${s.o.x}, ${s.o.z}) is not reachable from the door`);
    }
  }
  return { ok: issues.length === 0, issues: [...new Set(issues)].slice(0, 20) };
}

export function generateOptions(room: Room, intent: Intent, assets: Map<string, Asset>): Option[] {
  const strategies: [string, string, (r: Room, i: Intent) => PlannedObject[]][] = [
    ["Focused rows", "rows", rows],
    ["Collaborative clusters", "clusters", clusters],
    ["Open perimeter", "perimeter", perimeter],
  ];
  return strategies.map(([title, strategy, fn]) => {
    const objects = intent.desks > 0 ? fn(room, intent) : [];
    decor(room, intent, objects, assets);
    const usable = objects.filter((o) => assets.has(o.assetId));
    const seats = usable.filter((o) => assets.get(o.assetId)?.category === "chairs").length;
    const desks = usable.filter((o) => /^desk-/.test(o.assetId)).length;
    const validation = validate(room, usable, assets);
    return {
      title, strategy, objects: usable, seats, validation,
      summary: `${title}: ${desks} ${intent.style} workstation${desks === 1 ? "" : "s"}${intent.desks > desks ? ` (only ${desks} of ${intent.desks} fit)` : ""}${intent.meeting ? ", meeting table" : ""}${intent.lounge ? ", lounge corner" : ""}${intent.ledAccent ? ", purple LED accents" : ""}${intent.plants ? ", indoor plants" : ""}.`,
    };
  });
}
