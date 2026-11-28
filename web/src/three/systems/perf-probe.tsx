"use client";

/**
 * Renderer statistics sampler (draw calls, triangles, frame time, visible characters). Publishes to
 * the perf store, which exposes window.__nexxusPerf for automated benchmarks. Note: frame times are
 * only meaningful on real GPUs — headless SwiftShader renders on the CPU.
 */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { usePerf } from "@/stores/perf";

function countCharacters(scene: THREE.Object3D) {
  let n = 0;
  scene.traverse((o) => {
    if (o.userData.nexxusCharacter && o.visible) n++;
  });
  return n;
}

/** Stops per-frame counter resets (restored on cleanup); PerfProbe resets them per sample window. */
function holdRenderCounters(gl: THREE.WebGLRenderer) {
  const prev = gl.info.autoReset;
  gl.info.autoReset = false;
  gl.info.reset();
  return () => {
    gl.info.autoReset = prev;
  };
}

export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  // Counters are accumulated across frames and averaged per window, so the renderer must not reset them.
  useEffect(() => holdRenderCounters(gl), [gl]);
  // Diagnostics for automated rendering checks (tools/screenshots); read-only use expected.
  useEffect(() => {
    (window as unknown as { __nexxusGL?: unknown }).__nexxusGL = { gl, scene, camera };
  }, [gl, scene, camera]);
  const frames = useRef<number[]>([]);
  const last = useRef(0);
  const windowStart = useRef(0);
  useFrame(() => {
    const now = performance.now();
    if (!last.current) {
      last.current = windowStart.current = now;
      return;
    }
    frames.current.push(now - last.current);
    last.current = now;
    if (frames.current.length >= 3 && now - windowStart.current > 1500) {
      windowStart.current = now;
      const f = [...frames.current].sort((a, b) => a - b);
      const avg = f.reduce((s, x) => s + x, 0) / f.length;
      usePerf.getState().set({
        fps: Math.round(1000 / avg),
        frameMs: Math.round(avg * 10) / 10,
        p95Ms: Math.round(f[Math.floor(f.length * 0.95)]! * 10) / 10,
        drawCalls: Math.round(gl.info.render.calls / f.length),
        triangles: Math.round(gl.info.render.triangles / f.length),
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        characters: countCharacters(scene),
      });
      frames.current = [];
      gl.info.reset();
    }
  });
  return null;
}
