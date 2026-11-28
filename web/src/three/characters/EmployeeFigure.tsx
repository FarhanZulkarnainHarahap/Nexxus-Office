"use client";

/**
 * PLACEHOLDER employee figure.
 *
 * Stand-in until the semi-realistic anime GLB characters (Phase 6) are rebuilt — the previous
 * Blender cast was lost. It is driven entirely by the real backend EmployeeState: the typing
 * motion only plays while status === WORKING, and the floating indicator shows the real
 * activity label/current task. Swap this component for a GLTF + AnimationMixer implementation
 * without changing its props.
 */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { OverlayHtml } from "../systems/overlay";
import * as THREE from "three";
import type { Employee } from "@/types/api";
import { employeeStatusMeta } from "@/lib/status";

const skin = new THREE.MeshStandardMaterial({ color: "#f1d3bf", roughness: 0.6 });
const trousers = new THREE.MeshStandardMaterial({ color: "#232034", roughness: 0.8 });
const shoes = new THREE.MeshStandardMaterial({ color: "#121016", roughness: 0.4 });

type Props = { employee: Employee; position: [number, number, number]; rotationY: number; selected: boolean; onSelect: () => void };

export function EmployeeFigure({ employee, position, rotationY, selected, onSelect }: Props) {
  const status = employee.state?.status ?? "OFFLINE";
  const working = status === "WORKING";
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const phase = useMemo(() => ([...employee.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 628) / 100, [employee.id]);

  const shirt = useMemo(() => new THREE.MeshStandardMaterial({ color: employee.accentColor, roughness: 0.75 }), [employee.accentColor]);
  const jacket = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(employee.accentColor).multiplyScalar(0.35), roughness: 0.7 }), [employee.accentColor]);
  const hair = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color("#2a1d2e").lerp(new THREE.Color(employee.accentColor), 0.25), roughness: 0.55 }), [employee.accentColor]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (torso.current) torso.current.position.y = Math.sin(t * 1.4) * 0.004; // breathing
    if (head.current) head.current.rotation.y = working ? Math.sin(t * 0.6) * 0.08 : Math.sin(t * 0.3) * 0.25;
    if (armL.current && armR.current) {
      // typing only while actually working
      const k = working ? 1 : 0;
      armL.current.rotation.x = -1.2 + Math.sin(t * 14) * 0.06 * k;
      armR.current.rotation.x = -1.2 + Math.sin(t * 14 + 1.7) * 0.06 * k;
    }
  });

  const meta = employeeStatusMeta[status];
  const label = employee.currentTask?.title ?? employee.state?.activityLabel ?? null;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      {/* seated pose; character faces +Z */}
      <group ref={torso}>
        {/* legs (thighs forward, shins down) */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.09, 0.5, 0]}>
            <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]} material={trousers} castShadow>
              <capsuleGeometry args={[0.065, 0.32, 4, 10]} />
            </mesh>
            <mesh position={[0, -0.22, 0.4]} material={trousers} castShadow>
              <capsuleGeometry args={[0.055, 0.36, 4, 10]} />
            </mesh>
            <mesh position={[0, -0.46, 0.44]} material={shoes} castShadow>
              <boxGeometry args={[0.09, 0.07, 0.22]} />
            </mesh>
          </group>
        ))}
        {/* torso with jacket */}
        <RoundedBox args={[0.36, 0.5, 0.22]} radius={0.08} position={[0, 0.82, -0.02]} material={jacket} castShadow />
        <RoundedBox args={[0.16, 0.42, 0.01]} radius={0.004} position={[0, 0.84, 0.095]} material={shirt} />
        {/* arms reaching to the keyboard */}
        {([[-1, armL], [1, armR]] as const).map(([s, ref]) => (
          <group key={s} ref={ref} position={[s * 0.22, 1.0, 0]}>
            <mesh position={[0, -0.16, 0]} material={jacket} castShadow>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
            </mesh>
            <mesh position={[0, -0.36, 0.02]} material={skin} castShadow>
              <sphereGeometry args={[0.045, 10, 8]} />
            </mesh>
          </group>
        ))}
        {/* neck + head + hair */}
        <mesh position={[0, 1.1, -0.02]} material={skin}>
          <cylinderGeometry args={[0.045, 0.05, 0.08, 10]} />
        </mesh>
        <group ref={head} position={[0, 1.24, -0.01]}>
          <mesh material={skin} castShadow scale={[1, 1.12, 1]}>
            <sphereGeometry args={[0.1, 20, 16]} />
          </mesh>
          <mesh material={hair} position={[0, 0.03, -0.015]} scale={[1.08, 1.05, 1.1]} castShadow>
            <sphereGeometry args={[0.1, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          </mesh>
          <mesh material={hair} position={[0, -0.03, -0.06]} scale={[1.02, 1.2, 0.6]}>
            <sphereGeometry args={[0.1, 16, 12]} />
          </mesh>
        </group>
      </group>

      {/* selection ring */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.1]}>
          <ringGeometry args={[0.42, 0.48, 40]} />
          <meshBasicMaterial color="#a78bfa" transparent opacity={0.9} toneMapped={false} />
        </mesh>
      )}

      {/* floating activity indicator (real state only) */}
      <OverlayHtml position={[0, 1.62, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className="flex flex-col items-center gap-0.5" style={{ transform: "translateY(-50%)" }}>
          {(working || status === "WAITING_APPROVAL" || status === "WAITING_INPUT" || selected) && (
            <div
              className="flex max-w-[180px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-lg backdrop-blur-md"
              style={{ borderColor: `${employee.accentColor}66`, background: "rgba(21,18,37,0.82)", color: "#f5f3ff" }}
            >
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: meta.tone === "warning" ? "#F59E0B" : working ? "#A78BFA" : "#22C55E" }} />
              <span className="truncate">{selected && !working ? employee.name : (label ?? meta.label)}</span>
            </div>
          )}
          {working && <div className="h-2 w-px bg-gradient-to-b from-[#a78bfa] to-transparent" />}
        </div>
      </OverlayHtml>
    </group>
  );
}
