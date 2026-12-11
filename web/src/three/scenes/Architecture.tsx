"use client";

/**
 * Architectural shell built from the layout API (floors + rooms). Walls stay code-generated so
 * rooms can be resized/edited, but use real CC0 PBR textures (web/public/textures, Poly Haven).
 *
 * Conventions: metres, floor at y=0, wall height 2.8 m, wall thickness 0.2 m.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { OverlayHtml } from "../systems/overlay";
import { materials } from "../materials/library";
import { useUI } from "@/stores/ui";
import type { Floor, Room } from "@/types/api";
import { deriveWalls, spans, type DoorSpec } from "../systems/walls";
import { someoneNear } from "../characters/presence";
import { boxPart, mergeParts, wallMatrix, type Part } from "../systems/batch";

export const WALL_H = 2.8;
const WALL_T = 0.2;
const SLAB_T = 0.45;
const CUT_H = 0.42;

// ───────────────────────── PBR surfaces ─────────────────────────

/** Room floorMaterial key → texture set (+ real-world size of one texture tile in metres). */
const FLOOR_TEX: Record<string, { id: string; meters: number; rough?: number; tint?: string }> = {
  "wood-oak": { id: "wood_floor", meters: 2.4 },
  "wood-walnut": { id: "herringbone_parquet", meters: 2.6, tint: "#8f7f78" },
  parquet: { id: "rectangular_parquet", meters: 2 },
  "marble-white": { id: "marble_floor", meters: 1.6, rough: 0.6 },
  "tile-terrazzo": { id: "terrazzo_tiles", meters: 2 },
  "carpet-sage": { id: "poly_wool_herringbone", meters: 1.5, tint: "#9fb3a4" },
  carpet: { id: "poly_wool_herringbone", meters: 1.5, tint: "#8e86a6" },
  "tile-raised": { id: "rubber_tiles", meters: 1.2, tint: "#6f6c7a" },
  deck: { id: "wood_floor_deck", meters: 2.4, tint: "#c9b8a6" },
  concrete: { id: "concrete_tiles_02", meters: 2.4 },
};

/** Texture setup for loaded PBR maps (runs in useTexture's onLoad, once per texture). */
function tile(tex: THREE.Texture | THREE.Texture[]) {
  for (const t of Array.isArray(tex) ? tex : [tex]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
}
function tileSRGB(tex: THREE.Texture | THREE.Texture[]) {
  tile(tex);
  for (const t of Array.isArray(tex) ? tex : [tex]) t.colorSpace = THREE.SRGBColorSpace;
}

function useSurface(id: string, tint = "#ffffff", rough?: number, gain = 1, albedo = true) {
  const map = useTexture(`/textures/${id}/albedo.webp`, tileSRGB);
  const [normalMap, roughnessMap] = useTexture([`/textures/${id}/normal.webp`, `/textures/${id}/rough.webp`], tile);
  return useMemo(
    () => new THREE.MeshStandardMaterial({ map: albedo ? map : null, normalMap, roughnessMap, color: new THREE.Color(tint).multiplyScalar(gain), roughness: rough ?? 1, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.55 }),
    [map, normalMap, roughnessMap, tint, rough, gain, albedo],
  );
}

/** Plane on XZ whose UVs are in "tiles" so one shared texture tiles at real-world scale. */
function floorPlane(w: number, d: number, meters: number, ox = 0, oz = 0) {
  const g = new THREE.PlaneGeometry(w, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + ox) / meters, (pos.getY(i) - oz) / meters);
  g.rotateX(-Math.PI / 2);
  return g;
}


// ───────────────────────── Walls ─────────────────────────

/** Visibility policy shared by exterior walls: cutaway (Sims), always up, or always down. */
function useWallScale(ref: React.RefObject<THREE.Group | null>, mid: [number, number], normal: [number, number]) {
  const mode = useUI((s) => s.wallMode);
  useFrame(({ camera }, dt) => {
    const g = ref.current;
    if (!g) return;
    const facing = (camera.position.x - mid[0]) * normal[0] + (camera.position.z - mid[1]) * normal[1] > 0;
    const target = mode === "up" ? 1 : mode === "down" ? CUT_H / WALL_H : facing ? CUT_H / WALL_H : 1;
    g.scale.y = THREE.MathUtils.damp(g.scale.y, target, 8, dt);
    g.visible = g.scale.y > 0.02;
  });
}

type MatKey = "plaster" | keyof ReturnType<typeof materials>;

/** Renders merged parts (one mesh per material). */
function Batched({ parts, plaster, shadows = true }: { parts: Part[]; plaster: THREE.Material; shadows?: boolean }) {
  const merged = useMemo(() => mergeParts(parts), [parts]);
  useEffect(() => () => merged.forEach(([, g]) => g.dispose()), [merged]);
  const lib = materials();
  return (
    <>
      {merged.map(([key, geo]) => {
        const material = key === "plaster" ? plaster : (lib as Record<string, THREE.Material>)[key]!;
        const transparent = material.transparent;
        return <mesh key={key} geometry={geo} material={material} castShadow={shadows && !transparent} receiveShadow={!transparent} renderOrder={transparent ? 2 : 0} />;
      })}
    </>
  );
}

const P = (mat: MatKey, size: [number, number, number], pos: [number, number, number], parent?: THREE.Matrix4, uv?: number) => boxPart(mat, size, pos, parent, uv);

function doorFrameParts(door: DoorSpec, H: number, depth: number, parent?: THREE.Matrix4): Part[] {
  const out: Part[] = [];
  for (const s of [-1, 1]) out.push(P("frame", [0.07, 2.2, depth + 0.02], [door.at + s * (door.width / 2 + 0.035), 1.1, 0], parent));
  out.push(P("frame", [door.width + 0.14, H - 2.2 + 0.02, depth], [door.at, 2.2 + (H - 2.2) / 2, 0], parent));
  out.push(P("steel", [door.width, 0.008, depth + 0.06], [door.at, 0.004, 0], parent));
  return out;
}

/** Exterior wall (wall-local parts; merged per material inside the wall so cutaway still animates per wall). */
function ExteriorWall({ from, to, normal, plaster, style = "window", doors = [] }: { from: [number, number]; to: [number, number]; normal: [number, number]; plaster: THREE.Material; style?: "window" | "solid" | "railing"; doors?: DoorSpec[] }) {
  const ref = useRef<THREE.Group>(null);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  useWallScale(ref, mid, normal);
  const parts = useMemo(() => {
    const SILL = 0.85, HEAD = 2.45;
    const out: Part[] = [];
    if (style === "railing") {
      // terrace: glass balustrade with posts and a walnut handrail (no window band)
      out.push(P("glass", [len, 1.0, 0.02], [0, 0.55, 0]));
      out.push(P("frame", [len, 0.05, 0.06], [0, 0.05, 0]));
      out.push(P("baseboard", [len, 0.05, 0.09], [0, 1.08, 0]));
      const n = Math.max(2, Math.round(len / 1.2));
      for (let i = 0; i <= n; i++) out.push(P("frame", [0.04, 1.06, 0.04], [-len / 2 + (len / n) * i, 0.53, 0]));
      return out;
    }
    // wall spans between door openings (an entrance door cuts the facade like an interior doorway)
    for (const [s, e] of spans(len, doors)) {
      const c = (s + e) / 2, w = e - s;
      if (style === "solid") out.push(P("plaster", [w, WALL_H, WALL_T], [c, WALL_H / 2, 0], undefined, 2.5));
      else {
        out.push(P("plaster", [w, SILL, WALL_T], [c, SILL / 2, 0], undefined, 2.5));
        out.push(P("plaster", [w, WALL_H - HEAD, WALL_T], [c, (WALL_H + HEAD) / 2, 0], undefined, 2.5));
        out.push(P("glass", [w, HEAD - SILL, 0.03], [c, (SILL + HEAD) / 2, 0]));
        const n = Math.max(1, Math.round(w / 1.5));
        for (let i = 0; i <= n; i++) out.push(P("frame", [0.06, HEAD - SILL, 0.12], [s + (w / n) * i, (SILL + HEAD) / 2, 0]));
        out.push(P("frame", [w, 0.05, 0.24], [c, SILL + 0.02, 0]));
        out.push(P("frame", [w, 0.05, 0.14], [c, HEAD - 0.025, 0]));
      }
      out.push(P("baseboard", [w + 0.01, 0.1, WALL_T + 0.025], [c, 0.05, 0]));
      for (let i = 0; i < Math.floor(w / 3); i++) out.push(P("outlet", [0.08, 0.12, 0.012], [s + 1.5 + i * 3, 0.32, WALL_T / 2 + 0.006]));
    }
    for (const d of doors) out.push(...doorFrameParts(d, WALL_H, WALL_T));
    out.push(P("wallCap", [len + WALL_T, 0.02, WALL_T + 0.02], [0, WALL_H + 0.01, 0]));
    return out;
  }, [len, style, doors]);
  return (
    <group position={[mid[0], 0, mid[1]]} rotation={[0, -angle, 0]}>
      <group ref={ref}>
        <Batched parts={parts} plaster={plaster} />
        {doors.length > 0 && <SlidingDoors doors={doors} angle={angle} mid={mid} offset={0.14} solid={false} />}
      </group>
    </group>
  );
}

/** All glass partitions of a floor → world-space parts (static, merged floor-wide by the caller). */
function glassPartitionParts(from: [number, number], to: [number, number], doors: DoorSpec[]): Part[] {
  const M = wallMatrix(from, to);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const H = 2.5;
  const out: Part[] = [];
  for (const [s, e] of spans(len, doors)) {
    const w = e - s, c = (s + e) / 2;
    const panes = Math.max(1, Math.round(w / 1.25));
    out.push(P("glass", [w, H, 0.02], [c, H / 2, 0], M));
    out.push(P("frame", [w, 0.08, 0.08], [c, 0.04, 0], M));
    out.push(P("frame", [w, 0.06, 0.08], [c, H, 0], M));
    for (let k = 0; k <= panes; k++) out.push(P("frame", [0.035, H, 0.06], [c - w / 2 + (w / panes) * k, H / 2, 0], M));
    out.push(P("frosted", [w, 0.32, 0.004], [c, 1.2, 0.012], M));
    out.push(P("accentPurple", [w, 0.012, 0.004], [c, 1.38, 0.013], M));
  }
  for (const d of doors) out.push(...doorFrameParts(d, H, 0.12, M));
  return out;
}

// ───────────────────────── Automatic sliding doors ─────────────────────────

const LEAF_H = 2.14;
const leafGeo = new THREE.BoxGeometry(1, 1, 1);

/**
 * Two sliding leaves per doorway, in wall-local space (x along the wall, door centred at `at`).
 * They part when a character is within reach of the doorway and close again once it is clear;
 * `offset` puts them just in front of the wall so they slide past it. `angle`/`mid` place the wall
 * on the floor for the proximity test (characters report floor-local positions).
 */
function SlidingDoors({ doors, angle, mid, offset, solid }: { doors: DoorSpec[]; angle: number; mid: [number, number]; offset: number; solid: boolean }) {
  const lib = materials();
  const leaves = useRef<(THREE.Group | null)[]>([]);
  const open = useRef<number[]>([]);
  const dirX = Math.cos(angle), dirZ = Math.sin(angle);
  useFrame((_, dt) => {
    doors.forEach((d, i) => {
      const near = someoneNear(mid[0] + d.at * dirX, mid[1] + d.at * dirZ, dirX, dirZ, d.width / 2 + 0.4, 1.2);
      const o = (open.current[i] = THREE.MathUtils.damp(open.current[i] ?? 0, near ? 1 : 0, near ? 7 : 3, dt));
      const lw = d.width / 2, travel = (lw - 0.08) * o;
      const l = leaves.current[i * 2], r = leaves.current[i * 2 + 1];
      if (l) {
        l.position.x = d.at - lw / 2 - travel;
        l.userData.open = o;
      }
      if (r) {
        r.position.x = d.at + lw / 2 + travel;
        r.userData.open = o;
      }
    });
  });
  const pane = solid ? lib.walnut : lib.glass;
  return (
    <>
      {doors.flatMap((d, i) =>
        [-1, 1].map((side, k) => {
          const lw = d.width / 2;
          return (
            <group key={`${i}${k}`} name="door-leaf" ref={(el) => void (leaves.current[i * 2 + k] = el)} position={[d.at + (side * lw) / 2, 0, offset]}>
              <mesh geometry={leafGeo} material={pane} scale={[lw - 0.01, LEAF_H, solid ? 0.04 : 0.018]} position={[0, LEAF_H / 2 + 0.01, 0]} renderOrder={solid ? 0 : 2} castShadow={solid} />
              {!solid && (
                <>
                  {/* stiles + rails, frosted privacy band and a pull handle on the meeting edge */}
                  <mesh geometry={leafGeo} material={lib.frame} scale={[0.035, LEAF_H, 0.03]} position={[(-side * lw) / 2 + side * 0.0175, LEAF_H / 2 + 0.01, 0]} />
                  <mesh geometry={leafGeo} material={lib.frame} scale={[0.035, LEAF_H, 0.03]} position={[(side * lw) / 2 - side * 0.0175, LEAF_H / 2 + 0.01, 0]} />
                  <mesh geometry={leafGeo} material={lib.frame} scale={[lw, 0.05, 0.03]} position={[0, 0.035, 0]} />
                  <mesh geometry={leafGeo} material={lib.frosted} scale={[lw - 0.06, 0.3, 0.004]} position={[0, 1.2, 0.012]} renderOrder={3} />
                </>
              )}
              <mesh geometry={leafGeo} material={lib.steel} scale={[0.02, 0.42, 0.05]} position={[(-side * lw) / 2 + side * 0.09, 1.05, 0]} />
            </group>
          );
        }),
      )}
    </>
  );
}

/** Door leaves for one glass partition (placed like the wall; glass walls don't scale with the cutaway). */
function GlassWallDoors({ from, to, doors }: { from: [number, number]; to: [number, number]; doors: DoorSpec[] }) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  return (
    <group position={[mid[0], 0, mid[1]]} rotation={[0, -angle, 0]}>
      <SlidingDoors doors={doors} angle={angle} mid={mid} offset={0.09} solid={false} />
    </group>
  );
}

/** Solid plaster interior wall with doors; merged per material, obeys the wall visibility mode. */
function SolidPartition({ from, to, doors = [], plaster }: { from: [number, number]; to: [number, number]; doors?: DoorSpec[]; plaster: THREE.Material }) {
  const ref = useRef<THREE.Group>(null);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  useWallScale(ref, mid, [Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))]);
  const parts = useMemo(() => {
    const t = WALL_T * 0.6;
    const out: Part[] = [];
    for (const [s, e] of spans(len, doors)) {
      const c = (s + e) / 2, w = e - s;
      out.push(P("plaster", [w, WALL_H, t], [c, WALL_H / 2, 0], undefined, 2.5));
      out.push(P("baseboard", [w, 0.1, t + 0.02], [c, 0.05, 0]));
      out.push(P("wallCap", [w, 0.02, t + 0.02], [c, WALL_H + 0.01, 0]));
    }
    for (const d of doors) out.push(...doorFrameParts(d, WALL_H, WALL_T));
    return out;
  }, [len, doors]);
  return (
    <group position={[mid[0], 0, mid[1]]} rotation={[0, -angle, 0]}>
      <group ref={ref}>
        <Batched parts={parts} plaster={plaster} />
        {doors.length > 0 && <SlidingDoors doors={doors} angle={angle} mid={mid} offset={0.14} solid />}
      </group>
    </group>
  );
}

// ───────────────────────── Floors ─────────────────────────

function RoomFloor({ room, selected, onSelect }: { room: Room; selected: boolean; onSelect: (id: string) => void }) {
  const spec = FLOOR_TEX[room.floorMaterial] ?? FLOOR_TEX["wood-oak"]!;
  const mat = useSurface(spec.id, spec.tint, spec.rough);
  const geo = useMemo(() => floorPlane(room.width, room.depth, spec.meters, room.x, room.z), [room.width, room.depth, spec.meters, room.x, room.z]);
  return (
    <group position={[room.x, 0, room.z]}>
      <mesh
        geometry={geo}
        material={mat}
        position={[0, 0.004, 0]}
        receiveShadow
        name={`room:${room.id}`}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onSelect(room.id);
        }}
      />
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <planeGeometry args={[room.width, room.depth]} />
          <meshBasicMaterial color="#8b5cf6" transparent opacity={0.1} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Optional ceilings: one downward-facing plane per room. Single-sided, so they are invisible from
 * the isometric camera above (automatic cutaway) and visible from inside rooms in free-camera view.
 * Recessed fixtures sit flush in the ceiling at the downlight positions.
 */
function Ceilings({ rooms }: { rooms: Room[] }) {
  const lib = materials();
  const fixtures = useMemo(() => {
    const out: [number, number][] = [];
    for (const r of rooms) {
      if (r.kind === "terrace") continue;
      const nx = Math.max(1, Math.round(r.width / 2.4)), nz = Math.max(1, Math.round(r.depth / 2.4));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([r.x - r.width / 2 + (r.width / nx) * (i + 0.5), r.z - r.depth / 2 + (r.depth / nz) * (j + 0.5)]);
    }
    return out;
  }, [rooms]);
  return (
    <group>
      {rooms.filter((r) => r.kind !== "terrace").map((r) => (
        // plane rotated to face −Y: front side visible from below only
        <mesh key={r.id} position={[r.x, WALL_H - 0.005, r.z]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[r.width, r.depth]} />
          <meshStandardMaterial color={r.kind === "meeting" || r.kind === "executive" ? "#7a6252" : "#f1eef6"} roughness={0.9} />
        </mesh>
      ))}
      {fixtures.map(([x, z], i) => (
        <mesh key={i} position={[x, WALL_H - 0.02, z]} rotation={[Math.PI / 2, 0, 0]} material={lib.lampShade}>
          <circleGeometry args={[0.09, 20]} />
        </mesh>
      ))}
    </group>
  );
}

/** Recessed ceiling downlights, emulated as soft spot pools (the ceiling itself is cut away). */
function Downlights({ rooms, night, enabled }: { rooms: Room[]; night: boolean; enabled: boolean }) {
  const group = useRef<THREE.Group>(null);
  const spots = useMemo(() => {
    const out: [number, number][] = [];
    for (const r of rooms) {
      const nx = Math.max(1, Math.round(r.width / 4.5)), nz = Math.max(1, Math.round(r.depth / 4.5));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([r.x - r.width / 2 + (r.width / nx) * (i + 0.5), r.z - r.depth / 2 + (r.depth / nz) * (j + 0.5)]);
    }
    return out.slice(0, 16);
  }, [rooms]);
  useLayoutEffect(() => {
    group.current?.children.forEach((c) => {
      const s = c as THREE.SpotLight;
      if (s.isSpotLight) {
        s.target.position.set(s.position.x, 0, s.position.z);
        s.target.updateMatrixWorld();
      }
    });
  }, [spots]);
  if (!enabled) return null;
  return (
    <group ref={group}>
      {spots.map(([x, z], i) => (
        <spotLight key={i} position={[x, 2.75, z]} angle={1.0} penumbra={0.9} decay={2} distance={7} intensity={night ? 16 : 9} color={night ? "#ffd9a8" : "#fff4e6"} />
      ))}
    </group>
  );
}

/** Builds the architectural shell for one floor from the API's room data. */
export function FloorShell({ floor, selectedRoomId, onSelectRoom, showLabels, night = false, downlights = true, ceilings = false }: {
  ceilings?: boolean;
  floor: Floor;
  selectedRoomId: string | null;
  onSelectRoom: (id: string) => void;
  showLabels: boolean;
  night?: boolean;
  downlights?: boolean;
}) {
  const W = floor.width, D = floor.depth;
  const corridor = useSurface("concrete_tiles_02", "#d9d6e2", 0.55);
  const plaster = useSurface("white_plaster_02", "#ece7f0", 0.9, 1, false);
  const corridorGeo = useMemo(() => floorPlane(W, D, 2.4), [W, D]);
  const walls = useMemo(() => deriveWalls(floor), [floor]);
  const glassParts = useMemo(() => walls.interior.filter((w) => !w.solid).flatMap((w) => glassPartitionParts(w.from, w.to, w.doors)), [walls]);

  return (
    <group>
      {/* structural slab with the Nexxus purple edge light */}
      <mesh position={[0, -SLAB_T / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[W + 0.4, SLAB_T, D + 0.4]} />
        <meshStandardMaterial color="#2f2550" roughness={0.75} />
      </mesh>
      <mesh position={[0, -SLAB_T + 0.02, 0]}>
        <boxGeometry args={[W + 0.44, 0.04, D + 0.44]} />
        <meshStandardMaterial color="#8b5cf6" emissive="#8b5cf6" emissiveIntensity={0.6} toneMapped={false} />
      </mesh>
      <mesh geometry={corridorGeo} material={corridor} receiveShadow name="floor-base" />

      {floor.rooms.map((r) => (
        <RoomFloor key={r.id} room={r} selected={selectedRoomId === r.id} onSelect={onSelectRoom} />
      ))}

      {walls.exterior.map((w, i) => (
        <ExteriorWall key={`x${i}`} from={w.from} to={w.to} normal={w.normal} plaster={plaster} style={w.railing ? "railing" : w.solid ? "solid" : "window"} doors={w.doors} />
      ))}
      {walls.interior.map((w, i) => (w.solid ? <SolidPartition key={`i${i}`} from={w.from} to={w.to} doors={w.doors} plaster={plaster} /> : null))}
      <Batched parts={glassParts} plaster={plaster} />
      {walls.interior.map((w, i) => (!w.solid && w.doors.length ? <GlassWallDoors key={`d${i}`} from={w.from} to={w.to} doors={w.doors} /> : null))}

      <Downlights rooms={floor.rooms.filter((r) => r.kind !== "terrace")} night={night} enabled={downlights} />
      {ceilings && <Ceilings rooms={floor.rooms} />}

      {showLabels &&
        floor.rooms.map((r) => (
          <OverlayHtml key={r.id} position={[r.x, 0.05, r.z + r.depth / 2 - 0.5]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
            <div className="rounded-md border border-white/10 bg-[#151225]/75 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[#d9d3f5] backdrop-blur-sm">{r.name}</div>
          </OverlayHtml>
        ))}
    </group>
  );
}
