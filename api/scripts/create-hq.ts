/**
 * Phase 4 proposed headquarters ("Nexxus HQ"): three floors laid out per the design brief,
 * furnished with the production GLB asset library.
 *
 * NON-DESTRUCTIVE: creates a *new* office for the dev company; the existing "Headquarters"
 * office and its saved layout are not touched. Re-running is a no-op unless --rebuild is given
 * (which deletes and recreates only the "Nexxus HQ" office).
 *
 *   npm run layout:hq                          # create if missing
 *   npm run layout:hq -- --rebuild             # recreate Nexxus HQ
 *   npm run layout:hq -- --assign-workstations # also move employees' workstations to Nexxus HQ
 *                                              # (previous assignments are backed up to .dev-data/)
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const OFFICE_NAME = "Nexxus HQ";
const W = 28, D = 18;
const PI = Math.PI;

type Door = { edge: "north" | "south" | "east" | "west"; at: number; width: number };
type RoomDef = { key: string; name: string; kind: string; x0: number; x1: number; z0: number; z1: number; floorMaterial: string; walls?: "glass" | "solid"; doors: Door[] };
type Obj = { key: string; room: string; assetId: string; x: number; y: number; z: number; rotationY: number; materials?: Record<string, string> };

class FloorPlan {
  rooms: RoomDef[] = [];
  objects: Obj[] = [];
  private n = 0;
  room(r: RoomDef) {
    this.rooms.push(r);
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const hw = (r.x1 - r.x0) / 2, hd = (r.z1 - r.z0) / 2;
    /** Place in room-local coordinates (origin = room centre). */
    const put = (assetId: string, lx: number, lz: number, rot = 0, y = 0, extra: Partial<Obj> = {}) => {
      const key = extra.key ?? `${r.key}-${assetId}-${++this.n}`;
      this.objects.push({ key, room: r.key, assetId, x: cx + lx, y, z: cz + lz, rotationY: rot, ...extra });
      return key;
    };
    return { put, hw, hd, cx, cz };
  }
}

/** Workstation: desk (user on +z when rot=0), monitors on top, chair, optional extras. Returns desk key. */
function workstation(put: ReturnType<FloorPlan["room"]>["put"], lx: number, lz: number, rot: number, opts: { setup?: string; chair?: string; desk?: string; key?: string; extras?: boolean } = {}) {
  const desk = opts.desk ?? "desk-standard";
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = (dx: number, dz: number): [number, number] => [lx + dx * c + dz * s, lz - dx * s + dz * c];
  const deskH = desk === "desk-standing" ? 1.05 : desk === "desk-executive" ? 0.77 : 0.75;
  const key = put(desk, lx, lz, rot, 0, opts.key ? { key: opts.key } : {});
  const [mx, mz] = local(0, -0.1);
  put(opts.setup ?? "computer-setup", mx, mz, rot, deskH);
  if (desk !== "desk-standing") {
    const [cxx, czz] = local(0, desk === "desk-executive" ? 0.85 : 0.72);
    put(opts.chair ?? "chair-office", cxx, czz, rot + PI);
  }
  if (opts.extras) {
    const [px, pz] = local(-0.62, -0.18);
    put("plant-succulent", px, pz, rot, deskH);
    const [nx, nz] = local(0.55, 0.12);
    put("notepads", nx, nz, rot + 0.3, deskH);
  }
  return key;
}

// ═══════════════════════════ FLOOR 1 — Operations & Reception ═══════════════════════════
function floor1() {
  const f = new FloorPlan();
  // Reception — the reference room
  {
    const { put, hd } = f.room({ key: "reception", name: "Reception", kind: "reception", x0: -6, x1: 4, z0: -9, z1: -2.5, floorMaterial: "marble-white", doors: [{ edge: "south", at: 0, width: 2.4 }, { edge: "north", at: 2.85, width: 1.8 }] }); // north = entrance from the glass lobby
    put("sign-nexxus", 0, -hd + 0.09, 0, 1.05);
    put("led-strip", -3.4, -hd + 0.12, 0, 2.5);
    put("led-strip", 3.4, -hd + 0.12, 0, 2.5);
    put("desk-reception", 0, -0.75, 0, 0, { key: "f1-reception-desk" });
    put("computer-dual", 0.35, -1.0, PI, 0.76);
    put("chair-office", 0.35, -1.95, 0);
    put("vase-ceramic-3", -1.1, -0.62, 0, 1.08);
    put("stationery", 0.95, -0.62, 0, 1.08);
    put("planter-tree", -4.35, -hd + 0.7, 0);
    put("planter-tree", 4.35, -hd + 0.7, 0);
    put("lamp-floor-arc", -3.9, 1.35, PI / 2);
    put("rug-lounge", -1.6, 1.85, 0);
    put("sofa-modern", -1.6, 2.75, PI);
    put("armchair-modern", -3.55, 1.65, PI / 2);
    put("armchair-modern", 0.35, 1.65, -PI / 2);
    put("table-coffee-round", -1.6, 1.6, 0);
    put("vase-ceramic-1", -1.4, 1.55, 0, 0.49);
    put("table-side", -3.25, 2.75, 0);
    put("plant-floor-medium", 3.95, 2.6, 0);
    put("art-abstract-1", 4.95 - 0.06, 0.4, -PI / 2, 1.15);
    put("cabinet-low", 3.95, -0.4, -PI / 2);
    put("books-encyclopedia", 3.9, -0.3, -PI / 2, 0.82);
  }
  // Data Entry department
  {
    const { put, hd } = f.room({ key: "data-entry", name: "Data Entry", kind: "data-entry", x0: -14, x1: -6, z0: -9, z1: -2.5, floorMaterial: "wood-oak", doors: [{ edge: "south", at: 2.2, width: 1.1 }] });
    for (let i = 0; i < 3; i++) workstation(put, -2.4 + i * 2.2, -1.35, 0, { key: i === 0 ? "f1-data-desk-1" : undefined, extras: i === 1 });
    for (let i = 0; i < 2; i++) workstation(put, -1.3 + i * 2.2, 1.6, PI, { setup: "computer-dual" });
    put("cabinet-filing", -3.55, -hd + 0.35, 0);
    put("cabinet-filing", -2.65, -hd + 0.35, 0);
    put("shelves-steel", 2.6, -hd + 0.45, 0);
    put("plant-floor-large", 3.6, 2.8, 0);
    put("clock-wall", 0, -hd + 0.14, 0, 2.1);
    put("trash-bin", -3.6, 2.9, 0);
  }
  // Core: elevator + stairs (stacked on every floor)
  {
    const { put, hd } = f.room({ key: "core", name: "Elevator & Stairs", kind: "core", x0: 4, x1: 8, z0: -9, z1: -2.5, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "south", at: -0.8, width: 1.6 }] });
    put("elevator", -0.8, -hd + 0.28, 0);
    put("staircase", 1.25, 0.6, 0);
  }
  // Administrative workspace
  {
    const { put, hd } = f.room({ key: "admin", name: "Administration", kind: "admin", x0: 8, x1: 14, z0: -9, z1: -2.5, floorMaterial: "parquet", doors: [{ edge: "south", at: -1.5, width: 1.1 }] });
    workstation(put, -1.2, -1.2, 0, { key: "f1-admin-desk", setup: "computer-setup", extras: true });
    workstation(put, 1.3, -1.2, 0, { setup: "laptop-modern" });
    put("bookshelf", 0, -hd + 0.25, 0);
    put("cabinet-drawers", 2.45, 1.5, -PI / 2);
    put("chair-visitor", -1.2, 1.4, PI);
    put("plant-floor-medium", -2.5, 2.7, 0);
  }
  // Pantry & coffee lounge
  {
    const { put, hd, hw } = f.room({ key: "pantry", name: "Pantry & Coffee Lounge", kind: "pantry", x0: -14, x1: -6, z0: -0.5, z1: 9, floorMaterial: "tile-terrazzo", doors: [{ edge: "north", at: 2.4, width: 1.4 }] });
    put("counter-kitchen", -hw + 0.36, -1.0, PI / 2);
    put("kitchen-upper", -hw + 0.2, -1.0, PI / 2, 1.5);
    put("coffee-machine", -hw + 0.38, -1.7, PI / 2, 0.92);
    put("microwave", -hw + 0.36, -0.2, PI / 2, 0.92);
    put("refrigerator", -hw + 0.42, 1.0, PI / 2);
    put("water-dispenser", -hw + 0.3, 2.0, PI / 2);
    put("table-dining-round", 0.4, -1.4, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      put("chair-dining", 0.4 + 0.95 * Math.sin(a), -1.4 + 0.95 * Math.cos(a), a + PI);
    }
    put("table-dining-round", 0.4, 2.3, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2 + PI / 4;
      put("chair-dining", 0.4 + 0.95 * Math.sin(a), 2.3 + 0.95 * Math.cos(a), a + PI);
    }
    put("sofa-lounge", hw - 0.55, 0.6, -PI / 2);
    put("table-coffee-round", hw - 1.9, 0.6, 0);
    put("plant-floor-large", hw - 0.5, hd - 0.5, 0);
    put("coffee-cart", hw - 0.7, -hd + 0.9, -PI / 2);
  }
  // Guest lounge (front of reception)
  {
    const { put, hd, hw } = f.room({ key: "guest-lounge", name: "Guest Lounge", kind: "lounge", x0: -6, x1: 4, z0: -0.5, z1: 9, floorMaterial: "wood-walnut", doors: [{ edge: "north", at: 0, width: 2.4 }, { edge: "south", at: 0, width: 2.2 }] });
    put("rug-lounge", -2.2, 0.2, 0);
    put("sofa-lounge", -2.2, 1.45, PI);
    put("armchair-midcentury", -4.0, -0.4, PI / 2);
    put("armchair-midcentury", -0.4, -0.4, -PI / 2);
    put("table-coffee-modern", -2.2, 0.0, 0);
    put("books-encyclopedia", -2.2, 0.0, 0, 0.39);
    put("rug-lounge", 2.4, 2.5, PI / 2);
    put("sofa-classic", 3.95, 2.5, -PI / 2);
    put("ottoman", 2.3, 2.5, 0);
    put("lamp-floor", 4.4, 4.2, 0); // behind the sofa — keeps the restroom door approach clear
    put("shelves-display", 0, -hd + 0.4, 0);
    put("plant-floor-large", -hw + 0.5, hd - 0.5, 0);
    put("plant-floor-large", hw - 0.5, -hd + 0.5, 0);
    put("art-abstract-2", -hw + 0.06, 2.2, PI / 2, 1.25);
    put("lamp-floor-arc", -4.6, 2.9, 0);
  }
  // Prayer room
  {
    const { put, hd } = f.room({ key: "prayer", name: "Prayer Room", kind: "prayer", x0: 4, x1: 8, z0: -0.5, z1: 4, floorMaterial: "carpet", walls: "solid", doors: [{ edge: "north", at: -1.0, width: 1.0 }] });
    for (let i = 0; i < 3; i++) put("rug-prayer", -1.1 + i * 1.1, 0.3, 0);
    put("cabinet-low", 0.9, -hd + 0.35, 0);
    put("plant-succulent", 0.5, -hd + 0.35, 0, 0.81);
  }
  // Restrooms
  {
    const { put, hd } = f.room({ key: "restrooms", name: "Restrooms", kind: "restroom", x0: 4, x1: 8, z0: 4, z1: 9, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "west", at: -1.2, width: 1.0 }] });
    put("restroom-vanity", -0.4, -hd + 0.35, 0);
    put("restroom-stall", -1.2, 1.6, PI);
    put("restroom-stall", 0.0, 1.6, PI);
    put("restroom-stall", 1.2, 1.6, PI);
    put("trash-bin", 1.6, -hd + 0.35, 0);
  }
  // Coffee lounge
  {
    const { put, hd, hw } = f.room({ key: "coffee-lounge", name: "Coffee Bar", kind: "cafe", x0: 8, x1: 14, z0: -0.5, z1: 9, floorMaterial: "wood-oak", doors: [{ edge: "north", at: -1.5, width: 1.4 }] });
    put("counter-kitchen", 0.5, -hd + 0.4, 0);
    put("kitchen-upper", 0.5, -hd + 0.18, 0, 1.5);
    put("coffee-machine", -0.2, -hd + 0.45, 0, 0.92);
    for (let i = 0; i < 3; i++) put("bar-stool", -0.4 + i * 0.75, -hd + 1.2, PI);
    put("sofa-modern", hw - 0.5, 2.0, -PI / 2);
    put("table-coffee-round", hw - 1.9, 2.0, 0);
    put("armchair-modern", hw - 3.2, 2.0, PI / 2);
    put("plant-floor-medium", -hw + 0.5, hd - 0.5, 0);
    put("plant-floor-large", hw - 0.5, hd - 0.5, 0);
    put("lamp-floor", -hw + 0.5, 1.0, 0);
  }
  return f;
}

// ═══════════════════════════ FLOOR 2 — Technology & Creative ═══════════════════════════
function floor2() {
  const f = new FloorPlan();
  {
    const { put, hd, hw } = f.room({ key: "programmer", name: "Programmer Department", kind: "programmer", x0: -14, x1: -2, z0: -9, z1: -2.5, floorMaterial: "wood-oak", doors: [{ edge: "south", at: 3.5, width: 1.2 }] });
    for (let i = 0; i < 4; i++) workstation(put, -4.2 + i * 2.2, -1.35, 0, { setup: i % 2 ? "computer-dual" : "computer-triple", key: i === 0 ? "f2-prog-desk-1" : undefined, extras: i === 2 });
    for (let i = 0; i < 3; i++) workstation(put, -3.1 + i * 2.2, 1.55, PI, { setup: "computer-dual" });
    put("desk-standing", hw - 0.95, 1.4, -PI / 2);
    put("computer-setup", hw - 0.85, 1.4, -PI / 2, 1.05);
    put("whiteboard", 0, -hd + 0.14, 0, 0.85);
    put("bookshelf", -hw + 0.25, 0.3, PI / 2);
    put("plant-floor-large", hw - 0.5, -hd + 0.5, 0);
    put("headphones", -4.0, -1.0, 0.4, 0.75);
    put("desktop-pc", -3.55, -1.25, 0);
  }
  {
    const { put, hd } = f.room({ key: "meeting", name: "Meeting Room", kind: "meeting", x0: -2, x1: 4, z0: -9, z1: -2.5, floorMaterial: "carpet", doors: [{ edge: "south", at: -2, width: 1.1 }] });
    put("table-meeting", 0, 0.15, 0);
    for (const x of [-1.1, 0, 1.1]) {
      put("chair-conference", x, 0.15 - 0.9, 0);
      put("chair-conference", x, 0.15 + 0.9, PI);
    }
    put("display-presentation", 0, -hd + 0.15, 0, 0.75);
    put("plant-floor-medium", 2.5, 2.6, 0);
  }
  {
    const { put, hd } = f.room({ key: "core", name: "Elevator & Stairs", kind: "core", x0: 4, x1: 8, z0: -9, z1: -2.5, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "south", at: -0.8, width: 1.6 }] });
    put("elevator", -0.8, -hd + 0.28, 0);
    put("staircase", 1.25, 0.6, 0);
  }
  {
    const { put } = f.room({ key: "server", name: "Server Room", kind: "server", x0: 8, x1: 14, z0: -9, z1: -2.5, floorMaterial: "tile-raised", walls: "solid", doors: [{ edge: "south", at: -2, width: 1.0 }] });
    for (let i = 0; i < 6; i++) put("server-rack", -1.9 + i * 0.65, -1.4, 0);
    for (let i = 0; i < 6; i++) put("server-rack", -1.9 + i * 0.65, 1.2, PI);
  }
  {
    const { put, hd, hw } = f.room({ key: "design", name: "UI/UX Design Studio", kind: "design", x0: -14, x1: -6, z0: -0.5, z1: 9, floorMaterial: "parquet", doors: [{ edge: "north", at: 2.4, width: 1.2 }] });
    workstation(put, -2.2, -2.6, 0, { setup: "computer-triple", key: "f2-design-desk-1" });
    workstation(put, 0.6, -2.6, 0, { setup: "computer-dual" });
    put("table-meeting", -0.6, 1.0, 0);
    for (const x of [-1.6, -0.6, 0.4]) put("chair-visitor", x, 1.9, PI);
    put("whiteboard", hw - 0.14, 0.6, -PI / 2, 0.85);
    put("shelves-display", -hw + 0.4, 2.6, PI / 2);
    put("lamp-desk", 1.15, -2.75, 0, 0.75);
    put("plant-floor-large", -hw + 0.5, hd - 0.5, 0);
    put("plant-floor-medium", hw - 0.5, hd - 0.5, 0);
  }
  {
    const { put, hd, hw } = f.room({ key: "collab", name: "Collaborative Workspace", kind: "breakout", x0: -6, x1: 2, z0: -0.5, z1: 9, floorMaterial: "wood-walnut", doors: [{ edge: "north", at: 0, width: 2.4 }] });
    put("table-meeting", 0, -1.5, 0);
    for (const x of [-1.1, 0, 1.1]) {
      put("chair-office", x, -2.4, 0);
      put("chair-office", x, -0.6, PI);
    }
    put("laptop-modern", -0.6, -1.6, 0, 0.76);
    put("laptop-modern", 0.7, -1.35, PI, 0.76);
    put("rug-lounge", 0, 2.4, 0);
    put("sofa-modern", 0, 3.45, PI);
    put("armchair-modern", -1.8, 2.2, PI / 2);
    put("armchair-modern", 1.8, 2.2, -PI / 2);
    put("table-coffee-round", 0, 2.2, 0);
    put("plant-floor-large", -hw + 0.5, hd - 0.5, 0);
    put("lamp-floor-arc", hw - 0.9, 3.4, -PI / 2);
  }
  {
    const { put, hd, hw } = f.room({ key: "research", name: "Research Department", kind: "research", x0: 2, x1: 8, z0: -0.5, z1: 9, floorMaterial: "carpet", doors: [{ edge: "north", at: 1.5, width: 1.1 }] });
    workstation(put, -1.2, -2.4, 0, { setup: "computer-dual", key: "f2-research-desk-1", extras: true });
    workstation(put, 1.2, -2.4, 0, { setup: "laptop-modern" });
    put("bookshelf", -hw + 0.25, 1.0, PI / 2);
    put("bookshelf", -hw + 0.25, 2.7, PI / 2);
    put("armchair-midcentury", 1.2, 2.4, PI);
    put("lamp-floor", 2.3, 3.4, 0);
    put("table-side", 0.1, 2.6, 0);
    put("plant-floor-medium", hw - 0.5, hd - 0.5, 0);
  }
  {
    const { put, hd, hw } = f.room({ key: "qa", name: "Quality Assurance", kind: "qa", x0: 8, x1: 14, z0: -0.5, z1: 9, floorMaterial: "wood-oak", doors: [{ edge: "north", at: -1.5, width: 1.1 }] });
    workstation(put, -1.2, -2.4, 0, { setup: "computer-dual", key: "f2-qa-desk-1" });
    workstation(put, 1.2, -2.4, 0, { setup: "computer-triple" });
    workstation(put, 0, 1.2, PI, { setup: "computer-setup", desk: "desk-standing" });
    put("whiteboard", hw - 0.14, 2.2, -PI / 2, 0.85);
    put("cabinet-filing", -hw + 0.45, 3.6, PI / 2);
    put("plant-floor-large", -hw + 0.5, hd - 0.5, 0);
  }
  return f;
}

// ═══════════════════════════ FLOOR 3 — Executive & Recreation ═══════════════════════════
function floor3() {
  const f = new FloorPlan();
  {
    const { put, hd, hw } = f.room({ key: "ceo", name: "CEO Executive Office", kind: "executive", x0: -14, x1: -5, z0: -9, z1: -2.5, floorMaterial: "wood-walnut", doors: [{ edge: "south", at: 3.2, width: 1.2 }] });
    workstation(put, -1.2, -1.3, 0, { desk: "desk-executive", setup: "computer-dual", chair: "chair-conference", key: "f3-ceo-desk" });
    put("lamp-desk", -2.05, -1.45, 0.4, 0.77);
    put("chair-visitor", -1.6, 0.6, PI);
    put("chair-visitor", -0.8, 0.6, PI);
    put("bookshelf", -2.4, -hd + 0.25, 0);
    put("bookshelf", -0.6, -hd + 0.25, 0);
    put("cabinet-modern", 2.2, -hd + 0.3, 0);
    put("rug-lounge", 2.6, 1.2, PI / 2);
    put("sofa-modern", hw - 0.55, 1.2, -PI / 2);
    put("armchair-modern", 1.4, 1.2, PI / 2);
    put("table-coffee-marble", 2.7, 1.2, 0);
    put("planter-tree", -hw + 0.6, 2.6, 0);
    put("art-abstract-2", -hw + 0.06, 0.2, PI / 2, 1.25);
    put("clock-wall", 2.2, -hd + 0.12, 0, 2.1);
  }
  {
    const { put, hd } = f.room({ key: "exec-meeting", name: "Executive Meeting Room", kind: "meeting", x0: -5, x1: 4, z0: -9, z1: -2.5, floorMaterial: "carpet", doors: [{ edge: "south", at: -3.2, width: 1.2 }] });
    put("table-meeting", 0, 0.2, 0);
    for (const x of [-1.1, 0, 1.1]) {
      put("chair-conference", x, 0.2 - 0.9, 0);
      put("chair-conference", x, 0.2 + 0.9, PI);
    }
    put("chair-conference", -2.15, 0.2, PI / 2);
    put("chair-conference", 2.15, 0.2, -PI / 2);
    put("display-presentation", 0, -hd + 0.15, 0, 0.75);
    put("planter-tree", -3.8, -hd + 0.7, 0);
    put("planter-tree", 3.8, -hd + 0.7, 0);
    put("cabinet-low", 3.6, 2.6, -PI / 2);
  }
  {
    const { put, hd } = f.room({ key: "core", name: "Elevator & Stairs", kind: "core", x0: 4, x1: 8, z0: -9, z1: -2.5, floorMaterial: "concrete", walls: "solid", doors: [{ edge: "south", at: -0.8, width: 1.6 }] });
    put("elevator", -0.8, -hd + 0.28, 0);
  }
  {
    const { put, hd, hw } = f.room({ key: "pm", name: "Project Manager Office", kind: "project-management", x0: 8, x1: 14, z0: -9, z1: -2.5, floorMaterial: "parquet", doors: [{ edge: "south", at: -1.5, width: 1.1 }] });
    workstation(put, 0, -1.3, 0, { setup: "computer-dual", key: "f3-pm-desk", extras: true });
    put("whiteboard", hw - 0.14, 0.4, -PI / 2, 0.85);
    put("chair-visitor", -0.4, 0.7, PI);
    put("chair-visitor", 0.4, 0.7, PI);
    put("shelves-steel", -1.4, -hd + 0.4, 0);
    put("plant-floor-large", -hw + 0.5, 2.7, 0);
  }
  {
    const { put, hd, hw } = f.room({ key: "billiard", name: "Billiard Room", kind: "recreation", x0: -14, x1: -6, z0: -0.5, z1: 9, floorMaterial: "wood-walnut", doors: [{ edge: "north", at: 2.4, width: 1.2 }] });
    put("billiard-table", 0, -0.6, 0);
    put("cue-rack", -hw + 0.12, -0.6, PI / 2, 0.25);
    put("sofa-lounge", 0, hd - 0.55, PI);
    put("table-side", -1.9, hd - 0.5, 0);
    put("bar-stool", hw - 0.5, -2.4, -PI / 2);
    put("bar-stool", hw - 0.5, -1.6, -PI / 2);
    put("plant-floor-large", hw - 0.5, hd - 0.5, 0);
    put("art-abstract-1", hw - 0.06, 1.2, -PI / 2, 1.15);
  }
  {
    const { put, hd, hw } = f.room({ key: "relax", name: "Relaxation Lounge", kind: "lounge", x0: -6, x1: 1, z0: -0.5, z1: 9, floorMaterial: "carpet", doors: [{ edge: "north", at: 0, width: 2.0 }] });
    put("rug-lounge", 0, 0.8, 0);
    put("sofa-lounge", 0, 2.05, PI);
    put("armchair-midcentury", -2.0, 0.5, PI / 2);
    put("armchair-midcentury", 2.0, 0.5, -PI / 2);
    put("ottoman", 0, -0.2, 0);
    put("table-side", -2.4, 2.0, 0);
    put("lamp-floor-arc", 2.6, 2.6, -PI / 2);
    put("shelves-display", 2.2, -hd + 0.4, 0); // beside, not behind, the north door
    put("plant-floor-large", -hw + 0.5, hd - 0.5, 0);
    put("plant-floor-medium", hw - 0.5, hd - 0.5, 0);
    put("planter-tree", -hw + 0.6, -hd + 0.7, 0);
  }
  {
    const { put, hd } = f.room({ key: "coffee-bar", name: "Coffee Bar", kind: "cafe", x0: 1, x1: 7, z0: -0.5, z1: 9, floorMaterial: "tile-terrazzo", doors: [{ edge: "north", at: -2.0, width: 1.6 }] }); // door clear of the counter
    put("counter-kitchen", 0, -hd + 0.4, 0);
    put("kitchen-upper", 0, -hd + 0.18, 0, 1.5);
    put("coffee-machine", -0.6, -hd + 0.45, 0, 0.92);
    put("refrigerator", 1.9, -hd + 0.42, 0);
    for (let i = 0; i < 3; i++) put("bar-stool", -0.9 + i * 0.75, -hd + 1.2, PI);
    put("table-dining-round", 0, 2.4, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      put("chair-dining", 0.95 * Math.sin(a), 2.4 + 0.95 * Math.cos(a), a + PI);
    }
    put("water-dispenser", 2.6, 3.9, 0);
  }
  {
    const { put, hd, hw } = f.room({ key: "interior", name: "Interior Designer Studio", kind: "design", x0: 7, x1: 14, z0: -0.5, z1: 9, floorMaterial: "parquet", doors: [{ edge: "north", at: -2, width: 1.1 }] });
    workstation(put, -1.3, -2.4, 0, { setup: "computer-dual", key: "f3-interior-desk", extras: true });
    workstation(put, 1.4, -2.4, 0, { setup: "laptop-modern", desk: "desk-standing" });
    put("table-meeting", 0, 1.3, PI / 2);
    put("shelves-display", hw - 0.4, 1.3, -PI / 2);
    put("chair-visitor", -1.0, 1.3, PI / 2);
    put("lamp-floor", -hw + 0.5, 3.6, 0);
    put("plant-floor-large", hw - 0.5, hd - 0.5, 0);
  }
  return f;
}

async function main() {
  const rebuild = process.argv.includes("--rebuild");
  const assign = process.argv.includes("--assign-workstations");
  const user = await prisma.user.findUnique({ where: { email: process.env.SEED_USER_EMAIL ?? "dev@nexxus.local" } });
  if (!user) throw new Error("Dev user not found — run the dev seed first");
  const companyId = user.companyId;

  const assets = new Set((await prisma.furnitureAsset.findMany({ select: { id: true } })).map((a) => a.id));
  let office = await prisma.office.findFirst({ where: { companyId, name: OFFICE_NAME } });
  if (office && !rebuild) {
    console.log(`"${OFFICE_NAME}" already exists (${office.id}); use --rebuild to recreate it. Nothing changed.`);
  } else {
    if (office) await prisma.office.delete({ where: { id: office.id } });
    office = await prisma.office.create({ data: { companyId, name: OFFICE_NAME, location: "Jakarta" } });
    const plans = [floor1(), floor2(), floor3()];
    const names = ["L1 Operations", "L2 Technology", "L3 Executive"];
    for (const [i, plan] of plans.entries()) {
      const floor = await prisma.floor.create({ data: { officeId: office.id, level: i + 1, name: `L${i + 1}`, elevation: i * 3.6, width: W, depth: D } });
      const roomIds = new Map<string, string>();
      for (const r of plan.rooms) {
        const room = await prisma.room.create({
          data: {
            floorId: floor.id, key: r.key, name: r.name, kind: r.kind, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, width: r.x1 - r.x0, depth: r.z1 - r.z0,
            floorMaterial: r.floorMaterial, wallMaterial: r.walls ?? "glass", doors: r.doors as unknown as Prisma.InputJsonValue,
          },
        });
        roomIds.set(r.key, room.id);
      }
      const missing = plan.objects.filter((o) => !assets.has(o.assetId));
      if (missing.length) throw new Error(`Unknown assets: ${[...new Set(missing.map((m) => m.assetId))].join(", ")}`);
      await prisma.officeObject.createMany({
        data: plan.objects.map((o) => ({
          floorId: floor.id, roomId: roomIds.get(o.room), assetId: o.assetId, x: round(o.x), y: round(o.y), z: round(o.z), rotationY: round(o.rotationY),
          materials: (o.materials ?? {}) as Prisma.InputJsonValue, meta: { key: o.key },
        })),
      });
      console.log(`${names[i]}: ${plan.rooms.length} rooms, ${plan.objects.length} objects`);
    }
    const floors = await prisma.floor.findMany({ where: { officeId: office.id }, include: { rooms: true, objects: true } });
    await prisma.officeLayoutVersion.create({ data: { officeId: office.id, version: 1, note: "Phase 4 proposed HQ layout", snapshot: JSON.parse(JSON.stringify(floors)) } });
    await prisma.company.update({ where: { id: companyId }, data: { defaultOfficeId: office.id } });
    console.log(`Created "${OFFICE_NAME}" (${office.id}) and set it as the default office.`);
  }

  if (assign) {
    const keyOf = async (key: string) => (await prisma.officeObject.findFirst({ where: { floor: { officeId: office.id }, meta: { path: ["key"], equals: key } } }))?.id;
    const map: Record<string, string> = {
      ceo: "f3-ceo-desk", "project-manager": "f3-pm-desk", programmer: "f2-prog-desk-1", designer: "f2-design-desk-1", "data-entry": "f1-data-desk-1",
      researcher: "f2-research-desk-1", qa: "f2-qa-desk-1", "interior-designer": "f3-interior-desk", admin: "f1-reception-desk",
    };
    const employees = await prisma.employee.findMany({ where: { companyId }, include: { role: true } });
    const backup = employees.map((e) => ({ id: e.id, name: e.name, workstationId: e.workstationId }));
    const dir = path.resolve(import.meta.dirname, "../.dev-data");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `workstations-backup-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(backup, null, 2));
    for (const e of employees) {
      const key = map[e.role.key];
      const id = key ? await keyOf(key) : undefined;
      if (id) await prisma.employee.update({ where: { id: e.id }, data: { workstationId: id } });
    }
    console.log(`Reassigned workstations to "${OFFICE_NAME}". Previous assignments backed up to ${file}`);
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;
main().finally(() => prisma.$disconnect());
