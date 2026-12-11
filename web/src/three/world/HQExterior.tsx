"use client";
/**
 * The HQ building exterior, derived from the real floor footprints and elevations.
 * Coordinates are relative to the ACTIVE floor (its finished floor is y = 0):
 *   • floors below the active one render as curtain-wall shells (the building you stand on),
 *   • floors above it (and the roof) render only in the zoomed-out city overview, so the interior stays visible,
 *   • a double-height glass lobby with a revolving door and signage sits on the L1 entrance facade (−z, at reception
 *     when present); its upper half shows only when it is entirely below the viewed floor or in the overview,
 *   • vertical timber-tone fins on every mullion, and a rooftop garden beside the plant zone (overview only).
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Floor } from "@/types/api";
import { useUI } from "@/stores/ui";
import { atriumSpec, buildAtrium, buildRoof, buildShellGeometry, GOLD, NAVY, SLAB, type FinGap } from "./hqGeometry";

const BAYS = 6;

function curtainTextures(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const W = 64 * BAYS, H = 160;
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const ca = mk(), ce = mk();
  const a = ca.getContext("2d")!, e = ce.getContext("2d")!;
  e.fillStyle = "#000"; e.fillRect(0, 0, W, H);
  const spandrel = Math.round(H * (0.75 / 3.6));
  for (let i = 0; i < BAYS; i++) {
    const x = i * 64;
    const g = a.createLinearGradient(0, 0, 0, H - spandrel);
    g.addColorStop(0, "#8fb6cc"); g.addColorStop(1, "#5d8aa4");
    a.fillStyle = g; a.fillRect(x, 0, 64, H - spandrel);
    a.fillStyle = "rgba(255,255,255,0.18)"; a.beginPath(); a.moveTo(x + 10, 0); a.lineTo(x + 26, 0); a.lineTo(x + 4, H - spandrel); a.lineTo(x, H - spandrel); a.fill();
    a.fillStyle = NAVY; a.fillRect(x, 0, 3, H); // mullion
    const warm = ["#ffe2b0", "#fff0cf", "#ffd89a"][i % 3]!;
    e.fillStyle = warm; e.globalAlpha = 0.55 + (i % 2) * 0.3; e.fillRect(x + 3, 6, 61, H - spandrel - 6); e.globalAlpha = 1;
  }
  a.fillStyle = NAVY; a.fillRect(0, H - spandrel, W, spandrel); // spandrel / slab edge
  a.fillStyle = GOLD; a.fillRect(0, H - spandrel + 4, W, 3);
  a.fillStyle = "#0e2238"; a.fillRect(0, 0, W, 4); // transom
  const t = (c: HTMLCanvasElement) => { const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  return [t(ca), t(ce)];
}

function signTextures(text: string): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const W = 1024, H = 160;
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const ca = mk(), ce = mk();
  const a = ca.getContext("2d")!, e = ce.getContext("2d")!;
  a.fillStyle = NAVY; a.fillRect(0, 0, W, H);
  a.fillStyle = GOLD; a.fillRect(0, H - 14, W, 5);
  e.fillStyle = "#000"; e.fillRect(0, 0, W, H);
  for (const ctx of [a, e]) {
    ctx.font = "800 92px Inter, 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#f3f6fa";
    ctx.fillText(text, W / 2, H / 2 - 4);
  }
  const t = (c: HTMLCanvasElement) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
  return [t(ca), t(ce)];
}

function RevolvingDoor({ r, h, z, glass }: { r: number; h: number; z: number; glass: THREE.Material }) {
  const wings = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (wings.current) wings.current.rotation.y += dt * 0.35; });
  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, h / 2, 0]} material={glass}><cylinderGeometry args={[r, r, h, 28, 1, true]} /></mesh>
      <mesh position={[0, h + 0.12, 0]} castShadow><cylinderGeometry args={[r + 0.05, r + 0.05, 0.24, 28]} /><meshStandardMaterial color="#2a3440" roughness={0.4} metalness={0.6} /></mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[r, 28]} /><meshStandardMaterial color="#3b4048" roughness={0.6} metalness={0.4} /></mesh>
      <group ref={wings}>
        {[0, 1, 2, 3].map((k) => (
          <mesh key={k} rotation={[0, (k * Math.PI) / 2, 0]} position={[Math.cos((k * Math.PI) / 2) * r * 0.5, h / 2, -Math.sin((k * Math.PI) / 2) * r * 0.5]} material={glass}>
            <boxGeometry args={[r * 0.98, h - 0.1, 0.03]} />
          </mesh>
        ))}
        <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[0.07, 0.07, h, 10]} /><meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.8} /></mesh>
      </group>
    </group>
  );
}

export function HQExterior({ floors, active }: { floors: Floor[]; active: Floor }) {
  const night = useUI((s) => s.night);
  const overview = useUI((st) => st.overview);
  const sorted = useMemo(() => [...floors].sort((a, b) => a.level - b.level), [floors]);
  const base = active.elevation;
  const ground = sorted[0]!;
  const top = sorted[sorted.length - 1]!;
  const roofY = top.elevation - base + 3.6 - SLAB;
  const groundY = ground.elevation - base;
  const reception = useMemo(() => ground.rooms.find((x) => x.kind === "reception"), [ground]);
  const entranceX = reception ? Math.max(-ground.width / 2 + 6, Math.min(ground.width / 2 - 6, reception.x)) : 0;
  // the reception's doorway on the entrance facade (−z), if it has one — the revolving door lines up with it
  const facadeDoor = reception && Math.abs(reception.z - reception.depth / 2 + ground.depth / 2) < 0.05 ? reception.doors?.find((d) => d.edge === "north") : undefined;
  const doorX = facadeDoor ? reception!.x + facadeDoor.at - entranceX : 0;

  // Double-height lobby: rises of the first two storeys (default 3.6 m each).
  const atrium = useMemo(() => atriumSpec(ground.depth, [1, 2].map((i) => (sorted[i] ? sorted[i]!.elevation - sorted[i - 1]!.elevation : 3.6)), doorX), [ground.depth, sorted, doorX]);
  const atriumGeo = useMemo(() => buildAtrium(atrium), [atrium]);
  const finGap: FinGap = useMemo(() => ({ x0: entranceX - atrium.w / 2 - 0.3, x1: entranceX + atrium.w / 2 + 0.3, levels: sorted.slice(0, 2).map((f) => f.level) }), [entranceX, atrium.w, sorted]);
  const atriumUpperShown = overview || (sorted[1] ? active.level > sorted[1].level : true);

  const storeys = useMemo(() => sorted.map((f, i) => {
    const next = sorted[i + 1];
    return { level: f.level, first: i === 0, y0: f.elevation - base, y1: (next ? next.elevation : f.elevation + 3.6) - base - SLAB, w: f.width, d: f.depth };
  }), [sorted, base]);
  const lower = useMemo(() => buildShellGeometry(storeys.filter((s) => s.level < active.level).map((s) => ({ ...s, y0: s.y0 - SLAB + 0.001 })), 0.02, finGap), [storeys, active.level, finGap]);
  const upper = useMemo(() => buildShellGeometry(storeys.filter((s) => s.level >= active.level), 0.14, finGap), [storeys, active.level, finGap]);
  const hasLower = storeys.some((s) => s.level < active.level);
  const roof = useMemo(() => buildRoof(top.width, top.depth, roofY), [top.width, top.depth, roofY]);

  const [curtainMap, curtainGlow] = useMemo(() => curtainTextures(), []);
  const [signMap, signGlow] = useMemo(() => signTextures("NEXXUS OFFICE"), []);
  const mats = useMemo(() => ({
    glass: new THREE.MeshStandardMaterial({ map: curtainMap, emissiveMap: curtainGlow, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.18, metalness: 0.35 }),
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }),
    flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }),
    sign: new THREE.MeshStandardMaterial({ map: signMap, emissiveMap: signGlow, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.4 }),
    lobbyGlass: new THREE.MeshStandardMaterial({ color: "#b4d2e0", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
    lamp: new THREE.MeshStandardMaterial({ color: "#fff1d6", emissive: new THREE.Color("#ffcf8a"), emissiveIntensity: 0.2 }),
  }), [curtainMap, curtainGlow, signMap, signGlow]);
  const glassGlow = night ? 0.9 : 0, signGlowI = night ? 1.4 : 0.25;
  useEffect(() => () => { Object.values(mats).forEach((m) => { (m as THREE.MeshStandardMaterial).map?.dispose(); (m as THREE.MeshStandardMaterial).emissiveMap?.dispose(); m.dispose(); }); }, [mats]);
  useEffect(() => () => { lower.glass.dispose(); lower.solid.dispose(); }, [lower]);
  useEffect(() => () => { upper.glass.dispose(); upper.solid.dispose(); }, [upper]);
  useEffect(() => () => { roof.solid.dispose(); roof.glow.dispose(); }, [roof]);
  useEffect(() => () => Object.values(atriumGeo).forEach((g) => g.dispose()), [atriumGeo]);

  const zFront = atrium.zFace - atrium.d;
  return (
    <group name="hq-exterior">
      {hasLower && (
        <>
          <mesh geometry={lower.glass} material={mats.glass} material-emissiveIntensity={glassGlow} castShadow receiveShadow />
          <mesh geometry={lower.solid} material={mats.solid} castShadow receiveShadow />
        </>
      )}
      {/* Floors above the active one + roof garden: only when zoomed out to the city (keeps interiors visible). */}
      <group visible={overview}>
        <mesh geometry={upper.glass} material={mats.glass} material-emissiveIntensity={glassGlow} castShadow />
        <mesh geometry={upper.solid} material={mats.solid} castShadow />
        <mesh geometry={roof.solid} material={mats.flat} castShadow receiveShadow />
        <mesh geometry={roof.glow} material={mats.lamp} material-emissiveIntensity={night ? 2.2 : 0.2} />
        {/* Crown signage on the two street-facing sides */}
        <mesh position={[0, roofY + 1.75, -top.depth / 2 - 0.3]} rotation={[0, Math.PI, 0]} material={mats.sign} material-emissiveIntensity={signGlowI}><planeGeometry args={[Math.min(16, top.width * 0.6), 2.4]} /></mesh>
        <mesh position={[0, roofY + 1.75, top.depth / 2 + 0.3]} material={mats.sign} material-emissiveIntensity={signGlowI}><planeGeometry args={[Math.min(16, top.width * 0.6), 2.4]} /></mesh>
      </group>
      {/* Double-height glass lobby on the L1 entrance facade */}
      <group name="hq-lobby" position={[entranceX, groundY, 0]}>
        <mesh geometry={atriumGeo.lowFrame} material={mats.flat} castShadow receiveShadow />
        <mesh geometry={atriumGeo.lowGlass} material={mats.lobbyGlass} material-emissiveIntensity={night ? 0.35 : 0} />
        <group visible={atriumUpperShown}>
          <mesh geometry={atriumGeo.highFrame} material={mats.flat} castShadow receiveShadow />
          <mesh geometry={atriumGeo.highGlass} material={mats.lobbyGlass} />
        </group>
        <mesh position={[0, atrium.split - 0.275, zFront - 0.125]} rotation={[0, Math.PI, 0]} material={mats.sign} material-emissiveIntensity={signGlowI}><planeGeometry args={[3.3, 0.5]} /></mesh>
        <group position={[atrium.door.x, 0, 0]}>
          <RevolvingDoor r={atrium.door.r} h={atrium.door.h} z={zFront} glass={mats.lobbyGlass} />
        </group>
        <mesh position={[atrium.door.x, 0.012, zFront - 1.9]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[3.4, 1.4]} /><meshStandardMaterial color="#3b4048" roughness={0.95} /></mesh>
      </group>
    </group>
  );
}
