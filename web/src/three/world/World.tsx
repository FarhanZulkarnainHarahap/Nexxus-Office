"use client";
/**
 * Outdoor world around the office: the HQ exterior (relative to the active floor) and the generated city,
 * dropped by the active floor's elevation so interior coordinates stay at y = 0 for every floor.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Floor } from "@/types/api";
import { useUI } from "@/stores/ui";
import { City, ROAD_SURFACE_OFFSET } from "./City";
import { HQExterior } from "./HQExterior";
import { createCityPlan } from "./cityPlan";
import { daylight } from "./daylight";


/** Gradient sky dome + distance haze for the street-level (free) camera; the isometric view keeps the app backdrop. */
function Sky() {
  const hour = useUI((s) => s.sunHour);
  const free = useUI((s) => s.cameraMode === "free");
  const d = daylight(hour);
  const palette = { top: d.skyTop, horizon: d.skyHorizon, fog: d.fog };
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } },
    vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 horizon; varying vec3 vDir; void main() { float h = clamp(vDir.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, pow(h, 0.7)), 1.0); }",
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  if (!free) return null;
  return (
    <>
    <fog attach="fog" args={[palette.fog, 140, 520]} />
    <mesh renderOrder={-1} scale={800} material={material} material-uniforms-top-value={new THREE.Color(palette.top)} material-uniforms-horizon-value={new THREE.Color(palette.horizon)} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 16]} />
    </mesh>
    </>
  );
}

export function World({ floors, active }: { floors: Floor[]; active: Floor }) {
  const hqW = Math.max(...floors.map((f) => f.width)), hqD = Math.max(...floors.map((f) => f.depth));
  const plan = useMemo(() => createCityPlan({ hqWidth: hqW, hqDepth: hqD }), [hqW, hqD]);
  const groundY = Math.min(...floors.map((f) => f.elevation)) - active.elevation - ROAD_SURFACE_OFFSET;
  return (
    <group name="world">
      <Sky />
      <group position={[0, groundY, 0]}>
        <City plan={plan} hqW={hqW} hqD={hqD} />
      </group>
      <HQExterior floors={floors} active={active} />
    </group>
  );
}
