import type * as THREE from "three";

/**
 * Car paint for the city vehicle GLBs (tools/assets/optimize/vehicles.mjs). They carry vertex colours:
 * white = paint, plus fixed dark tyres (0.09), blue-grey glass (0.16, 0.22, 0.28) and grey trim (0.55),
 * all on ONE material. Stock three multiplies the per-instance colour over everything and gives every
 * part the same finish, so a green car had green tyres and windows and looked like matte clay.
 *
 * This patch, driven by the vertex colour:
 *   • tints only the paint with the instance colour,
 *   • gives the paint a glossy metallic finish, the glass a smooth reflective one, the tyres matte rubber.
 */
const STOCK = "vColor.rgb *= instanceColor.rgb;";
const PAINT_ONLY = `#ifdef USE_COLOR
	vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, smoothstep( 0.8, 0.95, min( color.r, min( color.g, color.b ) ) ) );
#else
	vColor.rgb *= instanceColor.rgb;
#endif`;
const PARTS_VERTEX = `
vPaint = 0.0; vGlass = 0.0; vTyre = 0.0;
#ifdef USE_COLOR
	vPaint = smoothstep( 0.8, 0.95, min( color.r, min( color.g, color.b ) ) );
	vGlass = ( 1.0 - vPaint ) * smoothstep( 0.03, 0.08, color.b - color.r ) * ( 1.0 - smoothstep( 0.3, 0.45, max( color.r, max( color.g, color.b ) ) ) );
	vTyre = ( 1.0 - smoothstep( 0.1, 0.16, max( color.r, max( color.g, color.b ) ) ) ) * ( 1.0 - vGlass );
#endif`;
const PARTS_FRAGMENT = `
roughnessFactor = mix( roughnessFactor, 0.24, vPaint );
metalnessFactor = mix( metalnessFactor, 0.55, vPaint );
roughnessFactor = mix( roughnessFactor, 0.05, vGlass );
metalnessFactor = mix( metalnessFactor, 0.35, vGlass );
roughnessFactor = mix( roughnessFactor, 0.92, vTyre );
metalnessFactor = mix( metalnessFactor, 0.0, vTyre );`;
const VARYINGS = "varying float vPaint;\nvarying float vGlass;\nvarying float vTyre;\n";

/** three's color_vertex chunk with the instance colour limited to paint vertices (null if the chunk changed). */
export function paintOnlyChunk(colorVertex: string) {
  return colorVertex.includes(STOCK) ? colorVertex.replace(STOCK, PAINT_ONLY) : null;
}

/** Shader edits for a vehicle material; returns null when three's chunks are not the expected ones. */
export function vehicleShader(shader: { vertexShader: string; fragmentShader: string }, colorVertex: string) {
  const chunk = paintOnlyChunk(colorVertex);
  const v = shader.vertexShader, f = shader.fragmentShader;
  if (!chunk || !v.includes("#include <color_vertex>") || !v.includes("#include <common>") || !f.includes("#include <metalnessmap_fragment>") || !f.includes("#include <common>")) return null;
  return {
    vertexShader: v.replace("#include <common>", `#include <common>\n${VARYINGS}`).replace("#include <color_vertex>", chunk + PARTS_VERTEX),
    fragmentShader: f.replace("#include <common>", `#include <common>\n${VARYINGS}`).replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>${PARTS_FRAGMENT}`),
  };
}

/** Gives a vehicle material per-part paint and finish; leaves it untouched if three's shaders differ. */
export function paintOnly(material: THREE.Material, colorVertex: string) {
  if (!paintOnlyChunk(colorVertex)) return material;
  material.onBeforeCompile = (shader) => {
    const out = vehicleShader(shader, colorVertex);
    if (out) Object.assign(shader, out);
  };
  material.customProgramCacheKey = () => "vehicle-paint-v2";
  material.needsUpdate = true;
  return material;
}

/**
 * Real-world car colours, weighted roughly like a city street (white, black, grey and silver most
 * common; blue and red next; a few beige, brown, green, teal, orange and yellow). Interleaved so
 * neighbouring ids (index % length) rarely share a colour.
 */
export const CAR_PAINT = [
  "#eef0f1", "#15171b", "#a7adb4", "#1f3b66", "#4a5058", "#9c1c1f", "#f4f4f1", "#26292e", "#c7ccd2",
  "#c9b48e", "#e8eaec", "#5f6670", "#7a1418", "#101216", "#2e5f86", "#b9bfc5", "#5a3f30", "#f0f1ee",
  "#24463a", "#33373d", "#8f969e", "#2c6f7a", "#e6e7e3", "#c25d1c", "#1a1c20", "#d9ad2b",
];
/** Delivery / cargo truck liveries. */
export const TRUCK_PAINT = ["#f2f2ef", "#e37b2c", "#2f5d8a", "#d8d2c4", "#b7262b", "#2f6b47", "#f1f1ee", "#3a3f46"];
