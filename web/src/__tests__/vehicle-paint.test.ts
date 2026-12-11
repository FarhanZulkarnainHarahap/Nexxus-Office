import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CAR_PAINT, paintOnly, paintOnlyChunk, vehicleShader } from "@/three/world/vehiclePaint";

describe("vehicle paint", () => {
  it("limits the instance colour to white (paint) vertices in three's colour chunk", () => {
    const chunk = paintOnlyChunk(THREE.ShaderChunk.color_vertex);
    expect(chunk).not.toBeNull();
    expect(chunk).toContain("mix( vec3( 1.0 ), instanceColor.rgb");
    expect(chunk).toContain("smoothstep( 0.8, 0.95");
    expect(chunk).toContain("#ifdef USE_INSTANCING_COLOR");
  });

  it("patches the real MeshStandardMaterial shaders: paint tint plus per-part finish", () => {
    const m = paintOnly(new THREE.MeshStandardMaterial({ vertexColors: true }), THREE.ShaderChunk.color_vertex);
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain("min( color.r");
    expect(shader.vertexShader).toContain("varying float vPaint;");
    expect(shader.fragmentShader).toContain("varying float vPaint;");
    expect(shader.fragmentShader).toMatch(/metalnessmap_fragment>\s*roughnessFactor = mix\( roughnessFactor, 0.24, vPaint \)/);
    expect(m.customProgramCacheKey()).toBe("vehicle-paint-v2");
  });

  it("skips the finish if three's shader layout is not the expected one", () => {
    expect(vehicleShader({ vertexShader: "void main(){}", fragmentShader: "void main(){}" }, THREE.ShaderChunk.color_vertex)).toBeNull();
  });

  it("uses a real-world palette: mostly neutral colours, no neighbours alike", () => {
    const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
    const sat = (h: string) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; return (Math.max(...c) - Math.min(...c)) / 255; };
    const neutral = CAR_PAINT.filter((h) => sat(h) < 0.12).length / CAR_PAINT.length;
    expect(neutral).toBeGreaterThan(0.5);
    expect(neutral).toBeLessThan(0.8);
    expect(CAR_PAINT.some((h) => lum(h) < 0.1) && CAR_PAINT.some((h) => lum(h) > 0.9)).toBe(true);
    for (let i = 0; i < CAR_PAINT.length; i++) expect(CAR_PAINT[i]).not.toBe(CAR_PAINT[(i + 1) % CAR_PAINT.length]);
  });

  it("leaves the material alone if three's chunk ever changes", () => {
    const m = new THREE.MeshStandardMaterial();
    const before = m.onBeforeCompile;
    expect(paintOnly(m, "something else")).toBe(m);
    expect(m.onBeforeCompile).toBe(before);
  });
});
