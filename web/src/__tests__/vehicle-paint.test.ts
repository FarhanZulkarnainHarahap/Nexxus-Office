import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { paintOnly, paintOnlyChunk } from "@/three/world/vehiclePaint";

describe("vehicle paint", () => {
  it("limits the instance colour to white (paint) vertices in three's colour chunk", () => {
    const chunk = paintOnlyChunk(THREE.ShaderChunk.color_vertex);
    expect(chunk).not.toBeNull();
    expect(chunk).toContain("mix( vec3( 1.0 ), instanceColor.rgb");
    expect(chunk).toContain("smoothstep( 0.8, 0.95");
    expect(chunk).toContain("#ifdef USE_INSTANCING_COLOR");
  });

  it("patches the material's vertex shader and gives it its own program", () => {
    const m = paintOnly(new THREE.MeshStandardMaterial({ vertexColors: true }), THREE.ShaderChunk.color_vertex);
    const shader = { vertexShader: "void main() {\n#include <color_vertex>\n}" } as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain("min( color.r");
    expect(m.customProgramCacheKey()).toBe("vehicle-paint-only");
  });

  it("leaves the material alone if three's chunk ever changes", () => {
    const m = new THREE.MeshStandardMaterial();
    const before = m.onBeforeCompile;
    expect(paintOnly(m, "something else")).toBe(m);
    expect(m.onBeforeCompile).toBe(before);
  });
});
