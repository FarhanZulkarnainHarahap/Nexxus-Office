/**
 * Environmental animation that costs no extra draw calls: shared materials are patched once
 * (onBeforeCompile) and driven by one clock uniform, so every copy of an asset animates — with a
 * per-object phase derived from its world position so copies don't move in lock-step.
 *
 *   code   — monitor code screens scroll line by line
 *   dash   — dashboards pulse gently with a sweeping highlight
 *   design — design canvases breathe slowly
 *   blink  — server-rack status LEDs blink, each LED at its own rate
 *   breathe — PC case LEDs fade in and out
 *   sway   — tree crowns bend in the wind (vertex displacement, instanced trees)
 *
 * `prefers-reduced-motion` freezes the clock (see AmbientClock).
 */
import * as THREE from "three";

export type AmbientKind = "code" | "dash" | "design" | "blink" | "breathe" | "sway";

/** Seconds since start; one shared uniform object for every patched material. */
export const ambientTime = { value: 0 };

const patched = new WeakSet<THREE.Material>();

/** Per-object phase in [0,1): hash of the object's world origin (instance or mesh). */
const PHASE = /* glsl */ `
  vec3 ambOrigin = vec3(0.0);
  #ifdef USE_INSTANCING
    ambOrigin = instanceMatrix[3].xyz;
  #endif
  ambOrigin = (modelMatrix * vec4(ambOrigin, 1.0)).xyz;
  vAmbPhase = fract(sin(dot(floor(ambOrigin.xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453);
  vAmbSeed = fract(sin(dot(floor(position * 25.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
`;

const FRAGMENT: Partial<Record<AmbientKind, string>> = {
  dash: /* glsl */ `
    #ifdef USE_EMISSIVEMAP
      float ambSweep = smoothstep(0.07, 0.0, abs(fract(vEmissiveMapUv.x * 0.8 - uAmbientTime * 0.15 + vAmbPhase) - 0.5));
    #else
      float ambSweep = 0.0;
    #endif
    totalEmissiveRadiance *= 0.92 + 0.08 * sin(uAmbientTime * 2.1 + vAmbPhase * 6.2832) + ambSweep * 0.35;
  `,
  design: /* glsl */ `totalEmissiveRadiance *= 0.94 + 0.06 * sin(uAmbientTime * 0.9 + vAmbPhase * 6.2832);`,
  blink: /* glsl */ `
    float ambRate = 0.5 + vAmbSeed * 2.5;
    float ambOn = step(0.3 + 0.4 * fract(vAmbSeed * 7.0), fract(uAmbientTime * ambRate + vAmbSeed + vAmbPhase));
    totalEmissiveRadiance *= mix(0.12, 1.0, ambOn);
  `,
  breathe: /* glsl */ `totalEmissiveRadiance *= 0.55 + 0.45 * (0.5 + 0.5 * sin(uAmbientTime * 1.6 + vAmbPhase * 6.2832));`,
};

const VERTEX_AFTER_UV: Partial<Record<AmbientKind, string>> = {
  // step-wise scroll ≈ one text line every half second (screen textures repeat)
  code: /* glsl */ `
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv.y += floor(uAmbientTime * 2.0 + vAmbPhase * 40.0) * 0.035;
    #endif
  `,
};

const VERTEX_AFTER_BEGIN: Partial<Record<AmbientKind, string>> = {
  sway: /* glsl */ `
    {
      vec3 ambO = vec3(0.0);
      #ifdef USE_INSTANCING
        ambO = instanceMatrix[3].xyz;
      #endif
      float ambBend = max(position.y + 1.0, 0.0) * 0.03;
      transformed.x += sin(uAmbientTime * 1.1 + ambO.x * 0.35 + ambO.z * 0.2) * ambBend;
      transformed.z += cos(uAmbientTime * 0.8 + ambO.z * 0.3 + ambO.x * 0.1) * ambBend * 0.7;
    }
  `,
};

/** Patches a material in place (idempotent). Returns the same material. */
export function animateMaterial<T extends THREE.Material>(material: T, kind: AmbientKind): T {
  if (patched.has(material)) return material;
  patched.add(material);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAmbientTime = ambientTime;
    const decl = "uniform float uAmbientTime;\nvarying float vAmbPhase;\nvarying float vAmbSeed;\n";
    shader.vertexShader = decl + shader.vertexShader.replace("void main() {", `void main() {\n${PHASE}`);
    if (VERTEX_AFTER_UV[kind]) shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>\n${VERTEX_AFTER_UV[kind]}`);
    if (VERTEX_AFTER_BEGIN[kind]) shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_AFTER_BEGIN[kind]}`);
    shader.fragmentShader = decl + shader.fragmentShader;
    if (FRAGMENT[kind]) shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${FRAGMENT[kind]}`);
  };
  // distinct program per kind (the default key is the callback source, identical for every kind)
  material.customProgramCacheKey = () => `nexxus-ambient-${kind}`;
  material.needsUpdate = true;
  return material;
}

/** Which ambient animation (if any) a GLB material gets, by material name and model URL. */
export function ambientKindFor(materialName: string, url: string): AmbientKind | null {
  if (materialName === "Screen_code") return "code";
  if (materialName === "Screen_dash") return "dash";
  if (materialName === "Screen_design") return "design";
  if (/^LED(Purple|White)$/.test(materialName)) {
    if (url.includes("/server-rack")) return "blink";
    if (url.includes("/desktop-pc")) return "breathe";
  }
  return null;
}
