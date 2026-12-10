"use client";

/**
 * Stand-alone character stage (Employees lineup + Employee detail): renders one or more employee
 * characters with a chosen clip, orbit controls and studio lighting.
 */
import { Suspense, use, useEffect, useMemo } from "react";
import { ModelBoundary } from "../ModelBoundary";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { getClip, CLIPS } from "./clips";
import { instantiate, setMorph } from "./vrm";
import { getEmployeeTemplate, type RoleTemplate } from "./manifest";
import { PerfProbe } from "../systems/perf-probe";


export const CLIP_IDS = Object.keys(CLIPS);

function Figure({ role, clip, x }: { role: RoleTemplate; clip: string; x: number }) {
  const t = role.template;
  const { root, morphMeshes, constraints } = useMemo(() => instantiate(t, role.palette, { outlines: true }), [t, role.palette]);
  const mixer = useMemo(() => new THREE.AnimationMixer(root), [root]);
  useEffect(() => {
    const a = mixer.clipAction(getClip(t, clip));
    a.reset().fadeIn(0.3).play();
    return () => void a.fadeOut(0.3);
  }, [mixer, t, clip]);
  useFrame((s, dt) => {
    mixer.update(dt);
    if (constraints) {
      root.updateMatrixWorld(true);
      constraints.update();
    }
    setMorph(morphMeshes, "Fcl_EYE_Close", (s.clock.elapsedTime + x) % 3.5 < 0.12 ? 1 : 0);
  });
  const scale = role.height / t.height;
  return <primitive object={root} position={[x, -t.footY * scale, 0]} scale={scale} userData={{ nexxusCharacter: true }} />;
}

function Member({ roleKey, model, clip, x }: { roleKey: string; model: string | null | undefined; clip: string; x: number }) {
  const role = use(getEmployeeTemplate(model, roleKey));
  return <Figure role={role} clip={clip} x={x} />;
}

function Cast({ roles, models, clip }: { roles: string[]; models?: (string | null)[]; clip: string }) {
  const spacing = 0.95;
  return (
    <>
      {roles.map((r, i) => (
        <Member key={`${r}-${i}`} roleKey={r} model={models?.[i]} clip={clip} x={(i - (roles.length - 1) / 2) * spacing} />
      ))}
    </>
  );
}

export default function CharacterStage({ roles, models, clip = "idle", camera = [0, 1.3, 3.2], target = [0, 0.95, 0] }: { roles: string[]; models?: (string | null)[]; clip?: string; camera?: [number, number, number]; target?: [number, number, number] }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: camera, fov: 32 }} shadows gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 4, 3]} intensity={2.2} castShadow />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={1.6} position={[0, 4, 2]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-3, 1.5, 1]} rotation-y={Math.PI / 2} scale={[3, 2, 1]} color="#c4b5fd" />
      </Environment>
      <ModelBoundary label="character preview">
        <Suspense fallback={null}>
          <Cast roles={roles} models={models} clip={clip} />
        </Suspense>
      </ModelBoundary>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.45} scale={12} blur={2.2} far={2} />
      <PerfProbe />
      <OrbitControls target={target} enablePan={false} minDistance={1} maxDistance={9} />
    </Canvas>
  );
}
