"use client";

/**
 * Procedural furniture models (meters, origin = footprint centre on the floor, front = +Z).
 *
 * These are an interim, code-built asset set so the office is fully interactive before the
 * Blender/GLB pipeline (Phase 5) lands. Each model is multi-part with real proportions, but they
 * are NOT the final art: replace entries in FURNITURE_MODELS with GLB loaders as licensed assets
 * are added to public/models and the asset manifest.
 */
import { memo, useMemo } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import { materials, type MaterialKey } from "../materials/library";

type V3 = [number, number, number];

/** Deterministic PRNG so procedural details are identical on every render and client. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

function B({ size, position, m, rotation, radius }: { size: V3; position: V3; m: MaterialKey; rotation?: V3; radius?: number }) {
  const mat = materials()[m];
  if (radius)
    return (
      <RoundedBox args={size} radius={radius} smoothness={3} position={position} rotation={rotation} material={mat} castShadow receiveShadow />
    );
  return (
    <mesh position={position} rotation={rotation} material={mat} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

function C({ r, h, position, m, rotation, rTop, seg = 20 }: { r: number; h: number; position: V3; m: MaterialKey; rotation?: V3; rTop?: number; seg?: number }) {
  return (
    <mesh position={position} rotation={rotation} material={materials()[m]} castShadow receiveShadow>
      <cylinderGeometry args={[rTop ?? r, r, h, seg]} />
    </mesh>
  );
}

function S({ r, position, m, scale }: { r: number; position: V3; m: MaterialKey; scale?: V3 }) {
  return (
    <mesh position={position} scale={scale} material={materials()[m]} castShadow>
      <sphereGeometry args={[r, 16, 12]} />
    </mesh>
  );
}

// ───────────────────────── Desks & tables ─────────────────────────

export const DeskStandard = memo(function DeskStandard() {
  const W = 1.6, D = 0.8, H = 0.75, T = 0.03;
  return (
    <group>
      <B size={[W, T, D]} position={[0, H - T / 2, 0]} m="oak" radius={0.008} />
      {/* steel sled legs */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (W / 2 - 0.06), 0, 0]}>
          <B size={[0.04, H - T, 0.04]} position={[0, (H - T) / 2, -D / 2 + 0.06]} m="blackMetal" />
          <B size={[0.04, H - T, 0.04]} position={[0, (H - T) / 2, D / 2 - 0.06]} m="blackMetal" />
          <B size={[0.04, 0.03, D - 0.08]} position={[0, 0.015, 0]} m="blackMetal" />
          <B size={[0.04, 0.04, D - 0.08]} position={[0, H - T - 0.02, 0]} m="blackMetal" />
        </group>
      ))}
      {/* modesty panel + cable tray */}
      <B size={[W - 0.16, 0.32, 0.015]} position={[0, H - T - 0.2, -D / 2 + 0.05]} m="darkLaminate" />
      {/* drawer pedestal */}
      <group position={[W / 2 - 0.3, 0, 0.02]}>
        <B size={[0.4, 0.58, 0.55]} position={[0, 0.31, 0]} m="whiteLaminate" radius={0.01} />
        {[0.16, 0.34, 0.5].map((y) => (
          <group key={y}>
            <B size={[0.38, 0.005, 0.005]} position={[0, y + 0.06, 0.277]} m="darkLaminate" />
            <B size={[0.12, 0.012, 0.015]} position={[0, y, 0.285]} m="steel" />
          </group>
        ))}
        {[-0.15, 0.15].map((x) => [-0.2, 0.2].map((z) => <S key={`${x}${z}`} r={0.018} position={[x, 0.018, z]} m="plasticBlack" />))}
      </group>
    </group>
  );
});

export const DeskExecutive = memo(function DeskExecutive() {
  const W = 2.0, D = 0.9, H = 0.76;
  return (
    <group>
      <B size={[W, 0.05, D]} position={[0, H - 0.025, 0]} m="walnut" radius={0.012} />
      {/* waterfall sides */}
      <B size={[0.05, H - 0.05, D]} position={[-W / 2 + 0.025, (H - 0.05) / 2, 0]} m="walnut" />
      {/* credenza block with marble front */}
      <B size={[0.55, H - 0.05, D - 0.1]} position={[W / 2 - 0.3, (H - 0.05) / 2, -0.02]} m="walnut" />
      <B size={[0.5, 0.6, 0.012]} position={[W / 2 - 0.3, 0.37, D / 2 - 0.07 + 0.006]} m="marble" />
      <B size={[W - 0.6, 0.4, 0.02]} position={[-0.25, H - 0.27, -D / 2 + 0.08]} m="walnut" />
      <B size={[W - 0.08, 0.006, 0.02]} position={[0, H - 0.055, D / 2 - 0.01]} m="chrome" />
      {/* desk accessories */}
      <B size={[0.22, 0.012, 0.3]} position={[-0.55, H + 0.006, 0.1]} m="leather" />
      <C r={0.035} h={0.1} position={[-0.8, H + 0.05, -0.2]} m="ceramic" />
    </group>
  );
});

export const DeskReception = memo(function DeskReception() {
  const W = 2.4, D = 0.8, H = 1.05;
  return (
    <group>
      {/* counter body with marble top and a purple light strip */}
      <B size={[W, H - 0.04, 0.12]} position={[0, (H - 0.04) / 2, D / 2 - 0.06]} m="whiteLaminate" radius={0.02} />
      <B size={[W + 0.04, 0.04, 0.34]} position={[0, H - 0.02, D / 2 - 0.15]} m="marble" />
      <B size={[W - 0.1, 0.02, 0.01]} position={[0, 0.12, D / 2 + 0.002]} m="accentPurple" />
      <B size={[W - 0.2, 0.03, D - 0.2]} position={[0, 0.74, -0.05]} m="oak" />
      {[-1, 1].map((s) => (
        <B key={s} size={[0.04, H - 0.04, D - 0.15]} position={[s * (W / 2 - 0.02), (H - 0.04) / 2, -0.06]} m="whiteLaminate" />
      ))}
    </group>
  );
});

export const TableMeeting = memo(function TableMeeting() {
  const W = 3.2, D = 1.3, H = 0.75;
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    const r = D / 2;
    s.moveTo(-W / 2 + r, -r);
    s.lineTo(W / 2 - r, -r);
    s.absarc(W / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-W / 2 + r, r);
    s.absarc(-W / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
    return s;
  }, []);
  return (
    <group>
      <mesh position={[0, H, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials().walnut} castShadow receiveShadow>
        <extrudeGeometry args={[shape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (W / 2 - 0.75), 0, 0]}>
          <C r={0.06} h={H - 0.05} position={[0, (H - 0.05) / 2, 0]} m="blackMetal" />
          <B size={[0.5, 0.02, 0.7]} position={[0, 0.01, 0]} m="blackMetal" radius={0.008} />
        </group>
      ))}
      {/* power/data hub */}
      <B size={[0.3, 0.015, 0.12]} position={[0, H + 0.008, 0]} m="plasticBlack" />
    </group>
  );
});

export const TableCoffee = memo(function TableCoffee() {
  return (
    <group>
      <B size={[1.1, 0.035, 0.6]} position={[0, 0.4, 0]} m="marble" radius={0.01} />
      <B size={[1.0, 0.02, 0.5]} position={[0, 0.12, 0]} m="walnut" />
      {[-1, 1].map((x) => [-1, 1].map((z) => <C key={`${x}${z}`} r={0.015} h={0.38} position={[x * 0.5, 0.19, z * 0.25]} m="chrome" seg={10} />))}
      <C r={0.09} h={0.03} position={[0.25, 0.43, 0]} m="ceramic" />
      <B size={[0.22, 0.03, 0.3]} position={[-0.25, 0.433, 0.05]} m="fabricPurple" rotation={[0, 0.3, 0]} />
    </group>
  );
});

// ───────────────────────── Seating ─────────────────────────

export const ChairOffice = memo(function ChairOffice() {
  return (
    <group>
      {/* five-star base with casters */}
      {Array.from({ length: 5 }).map((_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i} rotation={[0, a, 0]}>
            <B size={[0.04, 0.03, 0.3]} position={[0, 0.07, 0.15]} m="blackMetal" rotation={[0.12, 0, 0]} />
            <S r={0.025} position={[0, 0.025, 0.29]} m="plasticBlack" />
          </group>
        );
      })}
      <C r={0.025} h={0.32} position={[0, 0.24, 0]} m="chrome" seg={12} />
      <C r={0.04} h={0.08} position={[0, 0.1, 0]} m="plasticBlack" seg={12} />
      {/* seat */}
      <B size={[0.5, 0.08, 0.48]} position={[0, 0.46, 0.02]} m="meshFabric" radius={0.03} />
      <B size={[0.34, 0.03, 0.3]} position={[0, 0.41, 0]} m="plasticBlack" />
      {/* backrest (mesh panel in a frame) + lumbar */}
      <group position={[0, 0, -0.22]} rotation={[-0.12, 0, 0]}>
        <B size={[0.46, 0.58, 0.04]} position={[0, 0.85, 0]} m="frame" radius={0.03} />
        <B size={[0.4, 0.52, 0.02]} position={[0, 0.85, 0.022]} m="meshFabric" />
        <B size={[0.32, 0.08, 0.04]} position={[0, 0.68, 0.035]} m="fabricPurple" radius={0.015} />
        <B size={[0.28, 0.12, 0.05]} position={[0, 1.2, 0.01]} m="meshFabric" radius={0.025} />
        <B size={[0.04, 0.32, 0.03]} position={[0, 0.48, -0.01]} m="blackMetal" />
      </group>
      {/* armrests */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.27, 0, 0]}>
          <B size={[0.03, 0.2, 0.03]} position={[0, 0.58, 0]} m="blackMetal" />
          <B size={[0.07, 0.03, 0.26]} position={[0, 0.69, 0.02]} m="plasticBlack" radius={0.012} />
        </group>
      ))}
    </group>
  );
});

export const Sofa3Seat = memo(function Sofa3Seat() {
  const W = 2.2, D = 0.9;
  return (
    <group>
      <B size={[W, 0.18, D]} position={[0, 0.17, 0]} m="fabricGrey" radius={0.04} />
      {[-1, 0, 1].map((i) => (
        <B key={i} size={[0.64, 0.14, 0.66]} position={[i * 0.66, 0.33, 0.08]} m="fabricGrey" radius={0.05} />
      ))}
      {[-1, 0, 1].map((i) => (
        <B key={i} size={[0.62, 0.42, 0.18]} position={[i * 0.66, 0.58, -D / 2 + 0.17]} m="fabricGrey" radius={0.07} rotation={[-0.12, 0, 0]} />
      ))}
      <B size={[W, 0.5, 0.14]} position={[0, 0.5, -D / 2 + 0.07]} m="fabricGrey" radius={0.04} />
      {[-1, 1].map((s) => (
        <B key={s} size={[0.16, 0.5, D]} position={[s * (W / 2 - 0.08), 0.33, 0]} m="fabricGrey" radius={0.06} />
      ))}
      <B size={[0.42, 0.38, 0.12]} position={[-0.72, 0.56, -0.12]} m="fabricPurple" radius={0.06} rotation={[-0.3, 0.25, 0.1]} />
      <B size={[0.4, 0.36, 0.12]} position={[0.75, 0.55, -0.12]} m="fabricCream" radius={0.06} rotation={[-0.3, -0.2, -0.08]} />
      {[-1, 1].map((x) => [-1, 1].map((z) => <C key={`${x}${z}`} r={0.025} h={0.08} position={[x * (W / 2 - 0.12), 0.04, z * (D / 2 - 0.1)]} m="walnut" seg={10} />))}
    </group>
  );
});

// ───────────────────────── Electronics ─────────────────────────

export const ComputerSetup = memo(function ComputerSetup({ on = true }: { on?: boolean }) {
  return (
    <group>
      {/* 27" monitor on a stand, screen faces +Z */}
      <group position={[0, 0, -0.1]}>
        <B size={[0.22, 0.012, 0.16]} position={[0, 0.006, 0]} m="steel" radius={0.004} />
        <B size={[0.04, 0.3, 0.025]} position={[0, 0.16, -0.03]} m="steel" />
        <B size={[0.62, 0.37, 0.025]} position={[0, 0.4, 0]} m="plasticBlack" radius={0.008} />
        <B size={[0.6, 0.34, 0.004]} position={[0, 0.405, 0.0135]} m={on ? "screen" : "screenOff"} />
      </group>
      {/* keyboard + mouse + pad */}
      <B size={[0.44, 0.018, 0.14]} position={[0, 0.009, 0.14]} m="plasticWhite" radius={0.005} />
      <B size={[0.42, 0.006, 0.12]} position={[0, 0.02, 0.14]} m="screenOff" />
      <B size={[0.26, 0.003, 0.22]} position={[0.36, 0.0015, 0.13]} m="meshFabric" />
      <S r={0.03} position={[0.36, 0.012, 0.13]} m="plasticWhite" scale={[0.8, 0.45, 1.3]} />
      <C r={0.04} h={0.1} position={[-0.36, 0.05, 0.05]} m="ceramic" seg={14} />
    </group>
  );
});

export const ServerRack = memo(function ServerRack() {
  const leds = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ y: 0.2 + i * 0.14, green: (i * 7) % 3 !== 0 })), []);
  return (
    <group>
      <B size={[0.6, 2.0, 1.0]} position={[0, 1.0, 0]} m="blackMetal" radius={0.01} />
      <B size={[0.54, 1.86, 0.01]} position={[0, 1.0, 0.501]} m="glass" />
      {leds.map((l, i) => (
        <group key={i}>
          <B size={[0.5, 0.1, 0.02]} position={[0, l.y, 0.48]} m="frame" />
          <B size={[0.012, 0.012, 0.005]} position={[0.2, l.y, 0.493]} m={l.green ? "ledGreen" : "ledBlue"} />
          <B size={[0.012, 0.012, 0.005]} position={[0.17, l.y, 0.493]} m="ledBlue" />
        </group>
      ))}
    </group>
  );
});

// ───────────────────────── Lighting ─────────────────────────

export const LampFloor = memo(function LampFloor() {
  return (
    <group>
      <C r={0.16} h={0.03} position={[0, 0.015, 0]} m="blackMetal" />
      <C r={0.012} h={1.4} position={[0, 0.72, 0]} m="blackMetal" seg={10} />
      <C r={0.2} rTop={0.13} h={0.3} position={[0, 1.52, 0]} m="lampShade" seg={24} />
    </group>
  );
});

// ───────────────────────── Plants ─────────────────────────

function Leaf({ position, rotation, scale = 1, dark }: { position: V3; rotation: V3; scale?: number; dark?: boolean }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.09, 0.12, 0, 0.28);
    s.quadraticCurveTo(-0.09, 0.12, 0, 0);
    return new THREE.ShapeGeometry(s, 6);
  }, []);
  return <mesh geometry={geo} position={position} rotation={rotation} scale={scale} material={materials()[dark ? "leafDark" : "leaf"]} castShadow />;
}

export const PlantFloor = memo(function PlantFloor() {
  const leaves = useMemo(() => {
    const out: { p: V3; r: V3; s: number; d: boolean }[] = [];
    const rnd = seeded(7);
    for (let i = 0; i < 46; i++) {
      const h = 0.55 + rnd() * 0.85;
      const a = rnd() * Math.PI * 2;
      const rad = 0.04 + rnd() * 0.16 * (1 - (h - 0.55) / 1.4);
      out.push({ p: [Math.cos(a) * rad, h, Math.sin(a) * rad], r: [-0.6 - rnd() * 0.7, a + Math.PI / 2, 0], s: 0.75 + rnd() * 0.6, d: rnd() > 0.55 });
    }
    return out;
  }, []);
  return (
    <group>
      <C r={0.2} rTop={0.24} h={0.42} position={[0, 0.21, 0]} m="ceramic" seg={24} />
      <C r={0.22} h={0.02} position={[0, 0.41, 0]} m="soil" seg={24} />
      <C r={0.018} h={1.0} position={[0, 0.9, 0]} m="walnut" seg={8} />
      {leaves.map((l, i) => (
        <Leaf key={i} position={l.p} rotation={l.r} scale={l.s} dark={l.d} />
      ))}
    </group>
  );
});

export const PlantSmall = memo(function PlantSmall() {
  return (
    <group>
      <C r={0.06} rTop={0.07} h={0.1} position={[0, 0.05, 0]} m="terracotta" />
      {Array.from({ length: 9 }).map((_, i) => (
        <Leaf key={i} position={[0, 0.09, 0]} rotation={[-0.5, (i / 9) * Math.PI * 2, 0]} scale={0.45} dark={i % 2 === 0} />
      ))}
    </group>
  );
});

// ───────────────────────── Storage ─────────────────────────

const bookColors: MaterialKey[] = ["fabricPurple", "leather", "fabricCream", "darkLaminate", "felt", "rugRed", "fabricGrey"];

export const Bookshelf = memo(function Bookshelf() {
  const W = 1.2, D = 0.4, H = 2.0;
  const books = useMemo(() => {
    const out: { x: number; y: number; w: number; h: number; m: MaterialKey; tilt: number }[] = [];
    const rnd = seeded(3);
    for (let shelf = 0; shelf < 4; shelf++) {
      let x = -W / 2 + 0.06;
      const y = 0.06 + shelf * 0.48;
      while (x < W / 2 - 0.2) {
        if (rnd() < 0.12) {
          x += 0.12;
          continue;
        }
        const w = 0.025 + rnd() * 0.03;
        const h = 0.22 + rnd() * 0.12;
        out.push({ x: x + w / 2, y, w, h, m: bookColors[Math.floor(rnd() * bookColors.length)]!, tilt: rnd() < 0.08 ? 0.25 : 0 });
        x += w + 0.003;
      }
    }
    return out;
  }, []);
  return (
    <group>
      {[-1, 1].map((s) => (
        <B key={s} size={[0.03, H, D]} position={[s * (W / 2 - 0.015), H / 2, 0]} m="oak" />
      ))}
      <B size={[W, H, 0.015]} position={[0, H / 2, -D / 2 + 0.008]} m="darkLaminate" />
      {[0, 1, 2, 3, 4].map((i) => (
        <B key={i} size={[W - 0.06, 0.025, D - 0.02]} position={[0, 0.04 + i * 0.48, 0]} m="oak" />
      ))}
      {books.map((b, i) => (
        <B key={i} size={[b.w, b.h, 0.2]} position={[b.x, b.y + b.h / 2, 0.02]} rotation={[0, 0, b.tilt]} m={b.m} />
      ))}
      <S r={0.07} position={[W / 2 - 0.15, 1.05, 0]} m="ceramic" />
      <PlantSmallAt position={[W / 2 - 0.15, 1.97, 0]} />
    </group>
  );
});

function PlantSmallAt({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <PlantSmall />
    </group>
  );
}

export const CabinetLow = memo(function CabinetLow() {
  return (
    <group>
      <B size={[1.2, 0.72, 0.5]} position={[0, 0.44, 0]} m="walnut" radius={0.01} />
      <B size={[1.22, 0.03, 0.52]} position={[0, 0.815, 0]} m="marble" />
      {[-0.3, 0.3].map((x) => (
        <group key={x}>
          <B size={[0.58, 0.68, 0.01]} position={[x, 0.44, 0.252]} m="walnut" />
          <B size={[0.01, 0.2, 0.015]} position={[x + (x < 0 ? 0.25 : -0.25), 0.5, 0.265]} m="chrome" />
        </group>
      ))}
      {[-1, 1].map((x) => [-1, 1].map((z) => <B key={`${x}${z}`} size={[0.03, 0.08, 0.03]} position={[x * 0.56, 0.04, z * 0.21]} m="blackMetal" />))}
      <PlantSmallAt position={[-0.4, 0.83, 0]} />
      {[0, 1, 2].map((i) => (
        <B key={i} size={[0.04, 0.26, 0.2]} position={[0.3 + i * 0.05, 0.96, 0]} m={bookColors[i]!} />
      ))}
    </group>
  );
});

// ───────────────────────── Decorations ─────────────────────────

export const Whiteboard = memo(function Whiteboard() {
  return (
    <group>
      <B size={[1.8, 1.0, 0.03]} position={[0, 1.45, 0]} m="frame" radius={0.006} />
      <B size={[1.74, 0.94, 0.005]} position={[0, 1.45, 0.017]} m="whiteboard" />
      {/* scribbles */}
      {[0, 1, 2, 3].map((i) => (
        <B key={i} size={[0.5 + (i % 2) * 0.3, 0.012, 0.002]} position={[-0.4 + (i % 2) * 0.15, 1.75 - i * 0.12, 0.021]} m={i === 0 ? "accentPurple" : "darkLaminate"} />
      ))}
      <B size={[0.5, 0.3, 0.002]} position={[0.5, 1.4, 0.021]} m="screenOff" />
      <B size={[1.6, 0.03, 0.06]} position={[0, 0.94, 0.03]} m="frame" />
    </group>
  );
});

export const RugPrayer = memo(function RugPrayer() {
  return (
    <group>
      <B size={[0.8, 0.012, 1.3]} position={[0, 0.006, 0]} m="rugRed" />
      <B size={[0.7, 0.002, 1.2]} position={[0, 0.013, 0]} m="rugGold" />
      <B size={[0.62, 0.003, 1.12]} position={[0, 0.0145, 0]} m="rugRed" />
      <B size={[0.3, 0.004, 0.3]} position={[0, 0.016, -0.38]} m="rugGold" rotation={[0, Math.PI / 4, 0]} />
    </group>
  );
});

// ───────────────────────── Kitchen & recreation ─────────────────────────

export const CounterKitchen = memo(function CounterKitchen() {
  return (
    <group>
      <B size={[2.4, 0.84, 0.6]} position={[0, 0.44, 0]} m="darkLaminate" />
      <B size={[2.44, 0.04, 0.65]} position={[0, 0.9, 0]} m="marble" />
      <B size={[2.4, 0.08, 0.56]} position={[0, 0.04, -0.02]} m="blackMetal" />
      {[-0.9, -0.3, 0.3, 0.9].map((x) => (
        <group key={x}>
          <B size={[0.58, 0.72, 0.01]} position={[x, 0.47, 0.302]} m="darkLaminate" />
          <B size={[0.3, 0.012, 0.015]} position={[x, 0.78, 0.312]} m="steel" />
        </group>
      ))}
      {/* sink */}
      <B size={[0.5, 0.02, 0.38]} position={[0.6, 0.92, 0]} m="steel" />
      <C r={0.012} h={0.26} position={[0.6, 1.05, -0.18]} m="chrome" seg={8} />
      <B size={[0.02, 0.02, 0.14]} position={[0.6, 1.17, -0.12]} m="chrome" />
    </group>
  );
});

export const CoffeeMachine = memo(function CoffeeMachine() {
  return (
    <group>
      <B size={[0.36, 0.06, 0.4]} position={[0, 0.03, 0]} m="steel" radius={0.01} />
      <B size={[0.36, 0.38, 0.14]} position={[0, 0.25, -0.13]} m="steel" radius={0.015} />
      <B size={[0.36, 0.1, 0.36]} position={[0, 0.45, -0.02]} m="steel" radius={0.015} />
      <B size={[0.12, 0.05, 0.012]} position={[-0.08, 0.45, 0.165]} m="screen" />
      {/* group head + portafilter */}
      <C r={0.035} h={0.05} position={[0.04, 0.37, 0.05]} m="chrome" />
      <B size={[0.02, 0.02, 0.16]} position={[0.04, 0.34, 0.15]} m="plasticBlack" />
      {/* steam wand */}
      <C r={0.006} h={0.16} position={[0.15, 0.3, 0.08]} m="chrome" seg={6} rotation={[0.2, 0, 0]} />
      {/* cups */}
      <C r={0.03} rTop={0.035} h={0.06} position={[0.04, 0.09, 0.07]} m="ceramic" />
      <C r={0.03} rTop={0.035} h={0.06} position={[-0.1, 0.51, 0]} m="ceramic" />
      <C r={0.03} rTop={0.035} h={0.06} position={[0.02, 0.51, 0]} m="ceramic" />
      <C r={0.06} h={0.2} position={[-0.12, 0.6, -0.1]} m="glass" />
    </group>
  );
});

export const BilliardTable = memo(function BilliardTable() {
  const W = 2.6, D = 1.5, H = 0.82;
  const balls = useMemo(
    () =>
      [
        { x: 0.6, z: 0, c: "#f5f3ff" },
        ...[0, 1, 2, 3, 4].flatMap((row) =>
          Array.from({ length: row + 1 }, (_, k) => ({ x: -0.5 - row * 0.055, z: (k - row / 2) * 0.062, c: ["#f59e0b", "#2563eb", "#ef4444", "#7c3aed", "#f97316", "#16a34a", "#7f1d1d", "#111"][(row * 3 + k) % 8]! })),
        ),
      ] as const,
    [],
  );
  return (
    <group>
      <B size={[W - 0.2, 0.2, D - 0.2]} position={[0, H - 0.18, 0]} m="walnut" />
      <B size={[W - 0.3, 0.02, D - 0.3]} position={[0, H - 0.07, 0]} m="felt" />
      {/* rails */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <B size={[W, 0.08, 0.14]} position={[0, H - 0.04, s * (D / 2 - 0.07)]} m="walnut" radius={0.015} />
          <B size={[0.14, 0.08, D]} position={[s * (W / 2 - 0.07), H - 0.04, 0]} m="walnut" radius={0.015} />
        </group>
      ))}
      {/* pockets */}
      {[-1, 0, 1].map((x) => [-1, 1].map((z) => <C key={`${x}${z}`} r={0.05} h={0.02} position={[x * (W / 2 - 0.12), H - 0.055, z * (D / 2 - 0.12)]} m="plasticBlack" />))}
      {/* legs */}
      {[-1, 1].map((x) => [-1, 1].map((z) => <C key={`${x}${z}`} r={0.07} rTop={0.09} h={H - 0.28} position={[x * (W / 2 - 0.25), (H - 0.28) / 2, z * (D / 2 - 0.22)]} m="walnut" />))}
      {balls.map((b, i) => (
        <mesh key={i} position={[b.x, H - 0.032, b.z]} castShadow>
          <sphereGeometry args={[0.028, 14, 10]} />
          <meshStandardMaterial color={b.c} roughness={0.15} />
        </mesh>
      ))}
      <C r={0.008} h={1.45} position={[0.3, H + 0.005, 0.35]} m="oak" rotation={[0, 0, Math.PI / 2 - 0.02]} seg={6} />
    </group>
  );
});

function Fallback({ width, depth, height }: { width: number; depth: number; height: number }) {
  return <B size={[width, height, depth]} position={[0, height / 2, 0]} m="fabricPurple" radius={0.02} />;
}

export const FURNITURE_MODELS: Record<string, React.ComponentType> = {
  "desk-standard": DeskStandard,
  "desk-executive": DeskExecutive,
  "desk-reception": DeskReception,
  "table-meeting": TableMeeting,
  "table-coffee": TableCoffee,
  "chair-office": ChairOffice,
  "sofa-3seat": Sofa3Seat,
  "computer-setup": ComputerSetup,
  "server-rack": ServerRack,
  "lamp-floor": LampFloor,
  "plant-floor": PlantFloor,
  "plant-small": PlantSmall,
  bookshelf: Bookshelf,
  "cabinet-low": CabinetLow,
  whiteboard: Whiteboard,
  "rug-prayer": RugPrayer,
  "counter-kitchen": CounterKitchen,
  "coffee-machine": CoffeeMachine,
  "billiard-table": BilliardTable,
};

export function FurnitureModel({ assetId, dims }: { assetId: string; dims?: { width: number; depth: number; height: number } }) {
  const M = FURNITURE_MODELS[assetId];
  if (M) return <M />;
  return <Fallback width={dims?.width ?? 0.6} depth={dims?.depth ?? 0.6} height={dims?.height ?? 0.6} />;
}
