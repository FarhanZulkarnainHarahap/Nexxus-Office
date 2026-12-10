"use client";
/**
 * Per-room set dressing derived from room kind + placed furniture — render-only, never saved to the layout and
 * never part of navigation (everything here is flat on the floor or sits on desk tops):
 *   • area rugs under the furniture cluster of lounges, meeting, executive, design and breakout rooms,
 *   • a brand medallion in reception, a safety border in the server room,
 *   • desk clutter (mugs, paper stacks, small plants) on work desks.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Floor, FurnitureAsset, OfficeObject, Room } from "@/types/api";

type RugStyle = { field: string; border: string; accent: string; motif: "lines" | "diamond" | "plain" | "rings" };
const RUGS: Record<string, RugStyle> = {
  lounge: { field: "#c9714f", border: "#7a3a2a", accent: "#f0d7b8", motif: "diamond" },
  breakout: { field: "#d9a35b", border: "#8a5a2b", accent: "#f6e7c8", motif: "lines" },
  recreation: { field: "#4f8a7b", border: "#2c5249", accent: "#d8efe5", motif: "rings" },
  executive: { field: "#1d3756", border: "#c9a45c", accent: "#9fb7cf", motif: "diamond" },
  office: { field: "#2b4563", border: "#c9a45c", accent: "#a7bed4", motif: "lines" },
  meeting: { field: "#3b3f4a", border: "#22252c", accent: "#6d7382", motif: "lines" },
  design: { field: "#9fb3a4", border: "#5d7464", accent: "#e8efe6", motif: "rings" },
  research: { field: "#8e86a6", border: "#57506d", accent: "#ddd8ea", motif: "plain" },
  "project-management": { field: "#5b6f8c", border: "#33425a", accent: "#c9d5e6", motif: "lines" },
  cafe: { field: "#b8553f", border: "#6e2f22", accent: "#f2d3b5", motif: "plain" },
};
const DESKS = new Set(["desk-standard", "desk-standing", "desk-executive"]);

function rugTexture(style: RugStyle): THREE.CanvasTexture {
  const S = 256, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = style.border; g.fillRect(0, 0, S, S);
  g.fillStyle = style.accent; g.fillRect(14, 14, S - 28, S - 28);
  g.fillStyle = style.field; g.fillRect(20, 20, S - 40, S - 40);
  g.strokeStyle = style.accent; g.globalAlpha = 0.55; g.lineWidth = 3;
  if (style.motif === "lines") for (let y = 44; y < S - 40; y += 22) { g.beginPath(); g.moveTo(36, y); g.lineTo(S - 36, y); g.stroke(); }
  if (style.motif === "diamond") { g.beginPath(); g.moveTo(S / 2, 40); g.lineTo(S - 40, S / 2); g.lineTo(S / 2, S - 40); g.lineTo(40, S / 2); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(S / 2, 80); g.lineTo(S - 80, S / 2); g.lineTo(S / 2, S - 80); g.lineTo(80, S / 2); g.closePath(); g.stroke(); }
  if (style.motif === "rings") for (let r = 24; r < S / 2 - 30; r += 22) { g.beginPath(); g.arc(S / 2, S / 2, r, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;
  // Fibre noise so the rug doesn't read as flat paint.
  const img = g.getImageData(0, 0, S, S);
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) { seed = (seed * 1103515245 + 12345) >>> 0; const n = ((seed >>> 16) & 31) - 16; img.data[i]! += n; img.data[i + 1]! += n; img.data[i + 2]! += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function medallionTexture(): THREE.CanvasTexture {
  const S = 512, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, S, S);
  g.fillStyle = "#14304d"; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#c9a45c"; g.lineWidth = 10; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 22, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 44, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#e9eef3"; g.font = "800 64px Inter, 'Segoe UI', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("NEXXUS", S / 2, S / 2 - 10);
  g.fillStyle = "#c9a45c"; g.font = "600 30px Inter, 'Segoe UI', Arial, sans-serif"; g.fillText("OFFICE", S / 2, S / 2 + 46);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function stripeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 16;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1e1f22"; g.fillRect(0, 0, 64, 16);
  g.fillStyle = "#f2c230";
  for (let x = -16; x < 64; x += 16) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 8, 16); g.lineTo(x + 16, 0); g.lineTo(x + 8, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const inRoom = (r: Room, o: { x: number; z: number }, inset = 0) => Math.abs(o.x - r.x) <= r.width / 2 - inset && Math.abs(o.z - r.z) <= r.depth / 2 - inset;

/** Rug rectangle: furniture cluster bounds (+0.6 m), clamped inside the room with a 0.45 m margin. */
export function rugRect(room: Room, objects: { x: number; z: number }[]) {
  const inside = objects.filter((o) => inRoom(room, o, 0.6));
  const hw = room.width / 2 - 0.45, hd = room.depth / 2 - 0.45;
  if (hw < 0.8 || hd < 0.8) return null;
  let x0 = room.x - hw * 0.6, x1 = room.x + hw * 0.6, z0 = room.z - hd * 0.6, z1 = room.z + hd * 0.6;
  if (inside.length >= 2) {
    x0 = Math.min(...inside.map((o) => o.x)) - 0.6; x1 = Math.max(...inside.map((o) => o.x)) + 0.6;
    z0 = Math.min(...inside.map((o) => o.z)) - 0.6; z1 = Math.max(...inside.map((o) => o.z)) + 0.6;
  }
  x0 = Math.max(x0, room.x - hw); x1 = Math.min(x1, room.x + hw); z0 = Math.max(z0, room.z - hd); z1 = Math.min(z1, room.z + hd);
  const w = Math.max(1.6, x1 - x0), d = Math.max(1.4, z1 - z0);
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.min(w, hw * 2), d: Math.min(d, hd * 2) };
}

/** Most open point of a room (max distance to any placed object), for floor inlays that must stay visible. */
export function openSpot(room: Room, objects: { x: number; z: number }[], radius: number) {
  const inside = objects.filter((o) => inRoom(room, o));
  const hw = Math.max(0, room.width / 2 - radius - 0.3), hd = Math.max(0, room.depth / 2 - radius - 0.3);
  let best = { x: room.x, z: room.z, clear: -Infinity };
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
    const x = room.x - hw + (2 * hw * i) / 12, z = room.z - hd + (2 * hd * j) / 12;
    const clear = inside.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.z - z)), Infinity);
    if (clear > best.clear + 1e-6) best = { x, z, clear };
  }
  return best;
}

/** Desk-top clutter spots in world space (deterministic per desk; skips spots already occupied by an object). */
export function clutterSpots(objects: OfficeObject[], assets: Map<string, FurnitureAsset>) {
  const out: { kind: "mug" | "papers" | "plant"; x: number; y: number; z: number; yaw: number; tint: number }[] = [];
  const raised = objects.filter((o) => o.y > 0.4);
  for (const o of objects) {
    if (!DESKS.has(o.assetId)) continue;
    const a = assets.get(o.assetId);
    if (!a) continue;
    const s = o.scale || 1, top = o.y + a.height * s, c = Math.cos(o.rotationY), sn = Math.sin(o.rotationY);
    const hash = Math.abs(Math.round(o.x * 73 + o.z * 151)) % 7;
    const local: [("mug" | "papers" | "plant"), number, number][] = [
      ["mug", a.width * s / 2 - 0.16, 0.06],
      ["papers", -(a.width * s / 2 - 0.26), 0.08],
    ];
    if (hash % 3 === 0) local.push(["plant", -(a.width * s / 2 - 0.12), -(a.depth * s / 2 - 0.14)]);
    for (const [kind, lx, lz] of local) {
      const x = o.x + lx * c + lz * sn, z = o.z - lx * sn + lz * c;
      if (raised.some((r) => r.id !== o.id && Math.hypot(r.x - x, r.z - z) < 0.3)) continue;
      out.push({ kind, x, y: top, z, yaw: o.rotationY + (hash - 3) * 0.12, tint: hash / 7 });
    }
  }
  return out;
}

function Rug({ rect, style }: { rect: { x: number; z: number; w: number; d: number }; style: RugStyle }) {
  const tex = useMemo(() => rugTexture(style), [style]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[rect.x, 0.009, rect.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[rect.w, rect.d]} />
      <meshStandardMaterial map={tex} roughness={0.97} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

const MUG_COLORS = ["#2f5d8a", "#e7e2d8", "#c94f45", "#c9a45c", "#3f6e4e", "#2b2f36", "#e58a4e"];
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _col = new THREE.Color();
type Spot = ReturnType<typeof clutterSpots>[number];
function fillInstances(mesh: THREE.InstancedMesh | null, list: Spot[], color?: (s: Spot) => string) {
  if (!mesh) return;
  list.forEach((s, i) => {
    mesh.setMatrixAt(i, _m4.compose(_v.set(s.x, s.y, s.z), _q.setFromAxisAngle(_up, s.yaw), _one));
    if (color) mesh.setColorAt(i, _col.set(color(s)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function DeskClutter({ spots }: { spots: ReturnType<typeof clutterSpots> }) {
  const mug = useRef<THREE.InstancedMesh>(null), papers = useRef<THREE.InstancedMesh>(null), pot = useRef<THREE.InstancedMesh>(null), leaf = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const m = new THREE.CylinderGeometry(0.042, 0.036, 0.1, 12); m.translate(0, 0.05, 0);
    const p = new THREE.BoxGeometry(0.24, 0.035, 0.31); p.translate(0, 0.0175, 0);
    const pt = new THREE.CylinderGeometry(0.055, 0.042, 0.09, 10); pt.translate(0, 0.045, 0);
    const lf = new THREE.IcosahedronGeometry(0.085, 0); lf.translate(0, 0.15, 0);
    return { m, p, pt, lf };
  }, []);
  const mats = useMemo(() => ({
    mug: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 }),
    papers: new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.9 }),
    pot: new THREE.MeshStandardMaterial({ color: "#d9cbb8", roughness: 0.8 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#4f8a4a", roughness: 0.8, flatShading: true }),
  }), []);
  const groups = useMemo(() => ({ mug: spots.filter((s) => s.kind === "mug"), papers: spots.filter((s) => s.kind === "papers"), plant: spots.filter((s) => s.kind === "plant") }), [spots]);
  useLayoutEffect(() => {
    fillInstances(mug.current, groups.mug, (sp) => MUG_COLORS[Math.floor(sp.tint * MUG_COLORS.length) % MUG_COLORS.length]!);
    fillInstances(papers.current, groups.papers);
    fillInstances(pot.current, groups.plant);
    fillInstances(leaf.current, groups.plant);
  }, [groups]);
  useEffect(() => () => { Object.values(geo).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); }, [geo, mats]);
  return (
    <group name="desk-clutter">
      {groups.mug.length > 0 && <instancedMesh ref={mug} args={[geo.m, mats.mug, groups.mug.length]} castShadow />}
      {groups.papers.length > 0 && <instancedMesh ref={papers} args={[geo.p, mats.papers, groups.papers.length]} receiveShadow />}
      {groups.plant.length > 0 && <instancedMesh ref={pot} args={[geo.pt, mats.pot, groups.plant.length]} />}
      {groups.plant.length > 0 && <instancedMesh ref={leaf} args={[geo.lf, mats.leaf, groups.plant.length]} castShadow />}
    </group>
  );
}

export function RoomDressing({ floor, assets, objects }: { floor: Floor; assets: Map<string, FurnitureAsset>; objects: OfficeObject[] }) {
  const rugs = useMemo(() => floor.rooms.flatMap((r) => {
    const style = RUGS[r.kind];
    if (!style) return [];
    const rect = rugRect(r, objects);
    return rect ? [{ id: r.id, rect, style }] : [];
  }), [floor.rooms, objects]);
  const reception = floor.rooms.find((r) => r.kind === "reception");
  const servers = useMemo(() => floor.rooms.filter((r) => r.kind === "server"), [floor.rooms]);
  const spots = useMemo(() => clutterSpots(objects, assets), [objects, assets]);
  const medallion = useMemo(() => (reception ? medallionTexture() : null), [reception]);
  const medR = reception ? Math.min(1.1, reception.width / 4, reception.depth / 3) : 0;
  const medAt = useMemo(() => (reception ? openSpot(reception, objects, medR) : null), [reception, objects, medR]);
  const stripes = useMemo(() => servers.flatMap((r) => {
    const inset = 0.35, w = r.width - inset * 2, d = r.depth - inset * 2;
    const edges: [number, number, number, number][] = [[r.x, r.z - d / 2, w, 0], [r.x, r.z + d / 2, w, 0], [r.x - w / 2, r.z, d, Math.PI / 2], [r.x + w / 2, r.z, d, Math.PI / 2]];
    return edges.map(([x, z, len, rot], i) => {
      const tex = stripeTexture();
      tex.repeat.set(len / 0.5, 1);
      return { key: `${r.id}-${i}`, x, z, len, rot, tex };
    });
  }), [servers]);
  useEffect(() => () => medallion?.dispose(), [medallion]);
  useEffect(() => () => stripes.forEach((s) => s.tex.dispose()), [stripes]);
  return (
    <group name="room-dressing">
      {rugs.map((r) => <Rug key={r.id} rect={r.rect} style={r.style} />)}
      {reception && medallion && medAt && (
        // Rotated 45° so the lettering reads upright from the default isometric view (camera at +x +z).
        <mesh position={[medAt.x, 0.01, medAt.z]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} receiveShadow>
          <circleGeometry args={[medR, 48]} />
          <meshStandardMaterial map={medallion} roughness={0.35} metalness={0.1} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      )}
      {stripes.map((st) => (
        <mesh key={st.key} position={[st.x, 0.011, st.z]} rotation={[-Math.PI / 2, 0, st.rot]}>
          <planeGeometry args={[st.len, 0.12]} />
          <meshStandardMaterial map={st.tex} roughness={0.6} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
      <DeskClutter spots={spots} />
    </group>
  );
}
