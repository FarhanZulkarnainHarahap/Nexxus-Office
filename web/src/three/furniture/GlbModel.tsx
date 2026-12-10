"use client";

/**
 * Production furniture rendering from GLB assets (web/public/models, Meshopt + WebP).
 *
 * - drei's useGLTF caches each URL once; meshes reuse the cached geometry and materials.
 * - <GlbModel> renders one object (with optional per-object material tints).
 * - <InstancedGlb> renders N copies of an asset as one InstancedMesh per sub-mesh
 *   (one draw call per sub-mesh instead of per object) — used for repeated, untinted furniture.
 * - Missing modelUrl → the interim procedural model is used, so old catalog rows never break.
 */
import { useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurnitureAsset, OfficeObject } from "@/types/api";
import { useUI } from "@/stores/ui";
import { FurnitureModel } from "./models";
import { ModelBoundary } from "../ModelBoundary";
import { ambientKindFor, animateMaterial } from "../systems/ambient";

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 };

const partsCache = new WeakMap<THREE.Object3D, Part[]>();

/**
 * Meshopt/KHR_mesh_quantization GLBs store normalized integer attributes. Baking transforms into
 * them or merging mixed types corrupts geometry, so convert every attribute to Float32 first.
 */
export function dequantize(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    const a = attr as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    const out = new Float32Array(a.count * a.itemSize);
    const get = [(i: number) => a.getX(i), (i: number) => a.getY(i), (i: number) => a.getZ(i), (i: number) => a.getW(i)];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = get[k]!(i); // getX… denormalize
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array as ArrayLike<number>), 1));
  return g;
}

/**
 * Flattens a loaded GLB into parts and merges every sub-mesh that shares a material into one
 * geometry (baked transforms) — a multi-object model costs one draw call per material.
 */
function partsOf(scene: THREE.Object3D, url: string): Part[] {
  let parts = partsCache.get(scene);
  if (parts) return parts;
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const g = dequantize(m.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const list = byMat.get(m.material) ?? [];
    list.push(g);
    byMat.set(m.material, list);
  });
  parts = [];
  for (const [material, geos] of byMat) {
    const ambient = ambientKindFor(material.name, url);
    if (ambient) animateMaterial(material, ambient);
    if (material.transparent) {
      material.side = THREE.DoubleSide;
      material.depthWrite = false;
    }
    const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0]!;
    if (merged) parts.push({ geometry: merged, material, matrix: new THREE.Matrix4() });
    else for (const g of geos) parts.push({ geometry: g, material, matrix: new THREE.Matrix4() });
  }
  partsCache.set(scene, parts);
  return parts;
}

/** Small surface items don't cast shadows (saves a shadow-pass draw call per part). */
function castsShadow(scene: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(scene);
  return box.max.y - box.min.y > 0.3;
}

const tintCache = new Map<string, THREE.Material>();
function tinted(material: THREE.Material, tint: string) {
  const key = `${material.uuid}:${tint}`;
  let m = tintCache.get(key);
  if (!m) {
    m = material.clone();
    const std = m as THREE.MeshStandardMaterial;
    if (std.color) std.color = std.color.clone().multiply(new THREE.Color(tint));
    tintCache.set(key, m);
  }
  return m;
}

/** Resolves an object's material choices to {slotMaterialName: tint}. */
export function resolveTints(asset: FurnitureAsset | undefined, choices: Record<string, string> | undefined) {
  if (!asset || !choices) return null;
  const out: Record<string, string> = {};
  for (const opt of asset.materialOptions ?? []) {
    const id = choices[opt.slot];
    const c = opt.choices.find((x) => x.id === id);
    if (c && c.tint.toLowerCase() !== "#ffffff") out[opt.slot] = c.tint;
  }
  return Object.keys(out).length ? out : null;
}

function GlbParts({ url, tints, ghost }: { url: string; tints?: Record<string, string> | null; ghost?: boolean }) {
  const { scene } = useGLTF(url);
  const parts = partsOf(scene, url);
  const shadow = useMemo(() => castsShadow(scene), [scene]);
  return (
    <>
      {parts.map((p, i) => {
        let mat = tints && tints[p.material.name] ? tinted(p.material, tints[p.material.name]!) : p.material;
        if (ghost) mat = ghostMaterial(mat);
        return (
          <mesh key={i} geometry={p.geometry} material={mat} matrixAutoUpdate={false} matrix={p.matrix} castShadow={shadow && !ghost && !p.material.transparent} receiveShadow />
        );
      })}
    </>
  );
}

const ghostCache = new Map<string, THREE.Material>();
function ghostMaterial(m: THREE.Material) {
  let g = ghostCache.get(m.uuid);
  if (!g) {
    g = m.clone();
    g.transparent = true;
    g.opacity = 0.6;
    g.depthWrite = false;
    ghostCache.set(m.uuid, g);
  }
  return g;
}

/** Picks the GLB for the current level of detail (falls back to full detail). */
export function useLodUrl(asset: Pick<FurnitureAsset, "modelUrl" | "lodUrls"> | undefined, forceFull = false) {
  const lod = useUI((s) => s.lod);
  if (!asset?.modelUrl) return null;
  return !forceFull && lod === 1 && asset.lodUrls?.[0] ? asset.lodUrls[0] : asset.modelUrl;
}

export function AssetModel({ asset, assetId, tints, ghost, full }: { asset: FurnitureAsset | undefined; assetId: string; tints?: Record<string, string> | null; ghost?: boolean; full?: boolean }) {
  const url = useLodUrl(asset, full);
  const procedural = <FurnitureModel assetId={assetId} dims={asset} />;
  if (!url) return procedural;
  // a GLB that fails to load falls back to the procedural stand-in instead of taking the page down
  return (
    <ModelBoundary label={`furniture ${assetId}`} resetKey={url} fallback={procedural} onRetry={() => useGLTF.clear(url)}>
      <GlbParts url={url} tints={tints} ghost={ghost} />
    </ModelBoundary>
  );
}

const tmp = new THREE.Matrix4();
const objM = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);

/** Many copies of one asset, one InstancedMesh per sub-mesh. instanceId → objects[instanceId]. */
export function InstancedGlb({ url, objects, onSelect, onHover }: {
  url: string;
  objects: OfficeObject[];
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { scene } = useGLTF(url);
  const parts = partsOf(scene, url);
  const shadow = useMemo(() => castsShadow(scene), [scene]);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);

  useLayoutEffect(() => {
    parts.forEach((p, pi) => {
      const im = refs.current[pi];
      if (!im) return;
      objects.forEach((o, i) => {
        objM.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(up, o.rotationY), new THREE.Vector3(o.scale, o.scale, o.scale));
        im.setMatrixAt(i, tmp.multiplyMatrices(objM, p.matrix));
      });
      im.count = objects.length;
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    });
  }, [objects, parts]);

  const handlers = useMemo(
    () => ({
      onClick: (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.instanceId != null && objects[e.instanceId]) onSelect(objects[e.instanceId]!.id);
      },
      onPointerMove: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (e.instanceId != null && objects[e.instanceId]) {
          onHover(objects[e.instanceId]!.id);
          document.body.style.cursor = "pointer";
        }
      },
      onPointerOut: () => {
        onHover(null);
        document.body.style.cursor = "";
      },
    }),
    [objects, onSelect, onHover],
  );

  return (
    <>
      {parts.map((p, i) => (
        <instancedMesh
          key={`${i}:${objects.length}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          args={[p.geometry, p.material, objects.length]}
          castShadow={shadow && !p.material.transparent}
          receiveShadow
          frustumCulled
          {...handlers}
        />
      ))}
    </>
  );
}

export function preloadAssets(urls: (string | null | undefined)[]) {
  for (const u of new Set(urls)) if (u) useGLTF.preload(u);
}
