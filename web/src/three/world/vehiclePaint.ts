import type * as THREE from "three";

/**
 * The city vehicle GLBs (tools/assets/optimize/vehicles.mjs) carry vertex colours: white = paint, and
 * fixed dark tyres, blue-grey glass and grey trim. three multiplies the per-instance colour over ALL of
 * them, so a green car got green tyres and green windows. This patch tints only the paint: the instance
 * colour is applied in proportion to how white the vertex is (trim 0.55 and darker stay as authored).
 */
const STOCK = "vColor.rgb *= instanceColor.rgb;";
const PAINT_ONLY = `#ifdef USE_COLOR
	vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, smoothstep( 0.8, 0.95, min( color.r, min( color.g, color.b ) ) ) );
#else
	vColor.rgb *= instanceColor.rgb;
#endif`;

/** three's color_vertex chunk with the instance colour limited to paint vertices (null if the chunk changed). */
export function paintOnlyChunk(colorVertex: string) {
  return colorVertex.includes(STOCK) ? colorVertex.replace(STOCK, PAINT_ONLY) : null;
}

/** Makes a vehicle material tint only its paint; leaves it unchanged if three's chunk is not the expected one. */
export function paintOnly(material: THREE.Material, colorVertex: string) {
  const chunk = paintOnlyChunk(colorVertex);
  if (!chunk) return material;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", chunk);
  };
  material.customProgramCacheKey = () => "vehicle-paint-only";
  material.needsUpdate = true;
  return material;
}
