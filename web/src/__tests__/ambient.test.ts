import { describe, expect, it, beforeEach } from "vitest";
import * as THREE from "three";
import { ambientKindFor, ambientTime, animateMaterial, type AmbientKind } from "@/three/systems/ambient";
import { livePositions, someoneNear } from "@/three/characters/presence";

/** Runs a patched material's onBeforeCompile against three's real standard shader source. */
function compile(kind: AmbientKind) {
  const m = animateMaterial(new THREE.MeshStandardMaterial(), kind);
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return { m, shader };
}

describe("ambient material animation", () => {
  it("maps GLB materials to animations by name and model", () => {
    expect(ambientKindFor("Screen_code", "/models/furniture/electronics/computer-dual.glb")).toBe("code");
    expect(ambientKindFor("Screen_dash", "/models/x/laptop-modern.glb")).toBe("dash");
    expect(ambientKindFor("Screen_design", "/models/x/computer-triple.glb")).toBe("design");
    expect(ambientKindFor("LEDPurple", "/models/furniture/electronics/server-rack.glb")).toBe("blink");
    expect(ambientKindFor("LEDWhite", "/models/furniture/electronics/server-rack.lod1.glb")).toBe("blink");
    expect(ambientKindFor("LEDPurple", "/models/furniture/electronics/desktop-pc.glb")).toBe("breathe");
    // desk LED strips and everything else stay static
    expect(ambientKindFor("LEDPurple", "/models/furniture/desks/desk-standard.glb")).toBeNull();
    expect(ambientKindFor("Oak", "/models/furniture/electronics/server-rack.glb")).toBeNull();
  });

  it("injects into three's shader chunks and shares one clock uniform", () => {
    for (const kind of ["code", "dash", "design", "blink", "breathe", "sway"] as AmbientKind[]) {
      const { m, shader } = compile(kind);
      expect(shader.uniforms.uAmbientTime).toBe(ambientTime);
      expect(shader.vertexShader).toContain("vAmbPhase = fract(");
      expect(m.customProgramCacheKey()).toBe(`nexxus-ambient-${kind}`);
    }
    expect(compile("code").shader.vertexShader).toContain("vEmissiveMapUv.y += floor(uAmbientTime");
    expect(compile("blink").shader.fragmentShader).toMatch(/#include <emissivemap_fragment>\s+float ambRate/);
    expect(compile("sway").shader.vertexShader).toMatch(/#include <begin_vertex>\s+\{\s+vec3 ambO/);
  });

  it("patches a material only once", () => {
    const m = new THREE.MeshStandardMaterial();
    animateMaterial(m, "dash");
    const first = m.onBeforeCompile;
    animateMaterial(m, "blink");
    expect(m.onBeforeCompile).toBe(first);
    expect(m.customProgramCacheKey()).toBe("nexxus-ambient-dash");
  });
});

describe("automatic door proximity", () => {
  beforeEach(() => livePositions.clear());
  // door centred at (2, 0) in a wall running along +x
  it("opens for someone in front of or behind the doorway", () => {
    livePositions.set("a", { x: 2.3, y: 1.0 });
    expect(someoneNear(2, 0, 1, 0, 1.1, 1.4)).toBe(true);
    livePositions.set("a", { x: 1.6, y: -1.2 });
    expect(someoneNear(2, 0, 1, 0, 1.1, 1.4)).toBe(true);
  });
  it("stays closed for people walking past further along the wall or far away", () => {
    livePositions.set("a", { x: 4.0, y: 0.5 });
    livePositions.set("b", { x: 2.0, y: 3.0 });
    expect(someoneNear(2, 0, 1, 0, 1.1, 1.4)).toBe(false);
  });
  it("works for walls along z", () => {
    livePositions.set("a", { x: 0.8, y: 5.2 });
    expect(someoneNear(0, 5, 0, 1, 1.1, 1.4)).toBe(true);
    expect(someoneNear(0, 9, 0, 1, 1.1, 1.4)).toBe(false);
  });
});
