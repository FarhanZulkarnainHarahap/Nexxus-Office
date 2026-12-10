"use client";
/**
 * Animated landing doors for every elevator on the floor. The elevator GLB is a single mesh (its doors
 * are painted on), so two brushed-steel leaves are drawn just in front of the door panel, with a lit
 * cab behind them. They part when a character is at the landing — arrivals appear there, departures
 * walk there (characters/behaviour.ts) — stay open for a moment, then close. Render-only, never saved.
 *
 * Door geometry is measured from elevator.glb (KHR_mesh_quantization, node scale 1.4; checked against world
 * bounds in the browser): the painted steel door face spans x ±0.575 m, y 0.02–2.18 m and stands proud to
 * z ≈ 0.172 m (marble face 0.127 m), facing local +Z. Cab and leaves sit just in front of it.
 */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { materials } from "../materials/library";
import { someoneNear } from "../characters/presence";
import type { OfficeObject } from "@/types/api";

export const ELEVATOR_DOOR = { halfWidth: 0.575, height: 2.16, z: 0.181, cabZ: 0.175 } as const;
const HOLD = 1.6; // seconds the doors stay open after the landing clears

/** Opening of one leaf (0 closed … 1 open): width shrinks towards the outer jamb, like a telescopic leaf sliding into its pocket. */
export function leafLayout(open: number, side: -1 | 1) {
  const full = ELEVATOR_DOOR.halfWidth;
  const w = full * (1 - 0.94 * Math.max(0, Math.min(1, open)));
  return { width: w, x: side * (full - w / 2) };
}

export function ElevatorDoors({ objects, hiddenId }: { objects: OfficeObject[]; hiddenId?: string | null }) {
  const lifts = useMemo(() => objects.filter((o) => o.assetId === "elevator" && o.id !== hiddenId), [objects, hiddenId]);
  return (
    <>
      {lifts.map((o) => (
        <LandingDoors key={o.id} obj={o} />
      ))}
    </>
  );
}

function LandingDoors({ obj }: { obj: OfficeObject }) {
  const lib = materials();
  const leaves = useRef<(THREE.Group | null)[]>([]);
  const root = useRef<THREE.Group>(null);
  const state = useRef({ open: 0, hold: 0 });
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const cab = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e8e1d2", emissive: "#6b5f4a", emissiveIntensity: 0.9, roughness: 0.6 }), []);
  const seam = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2a2c31", roughness: 0.5, metalness: 0.6 }), []);
  const { halfWidth: hw, height: H, z, cabZ } = ELEVATOR_DOOR;
  const s = obj.scale ?? 1;
  // landing sensor: a box in front of the doors (floor-local), along the door plane
  const fx = Math.sin(obj.rotationY), fz = Math.cos(obj.rotationY);
  const ax = Math.cos(obj.rotationY), az = -Math.sin(obj.rotationY);
  const cx = obj.x + fx * 0.75 * s, cz = obj.z + fz * 0.75 * s;

  useFrame((_, dt) => {
    const st = state.current;
    if (someoneNear(cx, cz, ax, az, 0.9 * s, 0.9 * s)) st.hold = HOLD;
    else st.hold = Math.max(0, st.hold - dt);
    const want = st.hold > 0 ? 1 : 0;
    st.open = THREE.MathUtils.damp(st.open, want, want ? 4 : 2.2, dt);
    for (const side of [-1, 1] as const) {
      const g = leaves.current[side < 0 ? 0 : 1];
      if (!g) continue;
      const l = leafLayout(st.open, side);
      g.position.x = l.x;
      g.scale.x = l.width;
    }
    if (root.current) root.current.userData.open = st.open;
  });

  return (
    <group ref={root} name="elevator-door" position={[obj.x, obj.y, obj.z]} rotation={[0, obj.rotationY, 0]} scale={s}>
      {/* lit cab, only visible between the parting leaves */}
      <mesh geometry={geo} material={cab} scale={[hw * 2, H, 0.004]} position={[0, H / 2, cabZ]} />
      {[0, 1].map((i) => (
        <group key={i} ref={(el) => void (leaves.current[i] = el)} position={[(i ? 1 : -1) * hw * 0.5, 0, z]} scale={[hw, 1, 1]}>
          <mesh geometry={geo} material={lib.steel} scale={[1, H, 0.012]} position={[0, H / 2, 0]} castShadow />
          {/* dark seam on the meeting edge */}
          <mesh geometry={geo} material={seam} scale={[0.02, H, 0.014]} position={[i ? -0.49 : 0.49, H / 2, 0]} />
        </group>
      ))}
    </group>
  );
}
