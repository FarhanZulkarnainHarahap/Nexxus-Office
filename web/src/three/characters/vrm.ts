/**
 * Character templates: VRM 1.0 models and Mixamo-rigged GLB models.
 *
 * A model is parsed ONCE per URL; every employee gets a SkeletonUtils clone that shares geometry
 * and textures. Humanoid bones are resolved by name (VRM humanoid, or Mixamo names mapped to VRM
 * humanoid names) so animation clips (clips.ts) — authored as world-aligned humanoid deltas —
 * retarget onto any supported rig whose rest pose is a T-pose.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { VRMAimConstraint, VRMLoaderPlugin, VRMNodeConstraintManager, VRMRollConstraint, VRMRotationConstraint, type VRM, type VRMHumanBoneName } from "@pixiv/three-vrm";

export type BoneRest = { node: string; rest: THREE.Quaternion; parentWorld: THREE.Quaternion; restPos: THREE.Vector3 };

export type VrmTemplate = {
  url: string;
  /** "vrm" (VRM 1.0 with expressions/constraints) or "glb" (Mixamo-rigged glTF, no face rig). */
  kind: "vrm" | "glb";
  scene: THREE.Object3D;
  vrm: VRM | null;
  /** Y of the lowest vertex at rest (model units): characters are lifted so their feet touch the floor. */
  footY: number;
  /** Converts a world-space hips offset (metres) into the hips bone's parent space. */
  hipsParentInv: THREE.Matrix3;
  bones: Partial<Record<VRMHumanBoneName, BoneRest>>;
  /** Height of the hips above the feet at rest (model units = metres). */
  hipsHeight: number;
  /** Overall standing height (metres). */
  height: number;
  clips: Map<string, THREE.AnimationClip>;
};

const cache = new Map<string, Promise<VrmTemplate>>();

/** Mixamo bone name (without the "mixamorig:" prefix) → VRM humanoid bone name. */
export const MIXAMO_TO_HUMANOID: Record<string, VRMHumanBoneName> = {
  Hips: "hips", Spine: "spine", Spine1: "chest", Spine2: "upperChest", Neck: "neck", Head: "head",
  LeftShoulder: "leftShoulder", LeftArm: "leftUpperArm", LeftForeArm: "leftLowerArm", LeftHand: "leftHand",
  RightShoulder: "rightShoulder", RightArm: "rightUpperArm", RightForeArm: "rightLowerArm", RightHand: "rightHand",
  LeftUpLeg: "leftUpperLeg", LeftLeg: "leftLowerLeg", LeftFoot: "leftFoot", LeftToeBase: "leftToes",
  RightUpLeg: "rightUpperLeg", RightLeg: "rightLowerLeg", RightFoot: "rightFoot", RightToeBase: "rightToes",
  // Finger joints (added by tools/assets/optimize/finger-rig.mjs; standard Mixamo names on other rigs).
  ...fingerBones("Left", "left"),
  ...fingerBones("Right", "right"),
};

function fingerBones(m: "Left" | "Right", h: "left" | "right"): Record<string, VRMHumanBoneName> {
  const out: Record<string, VRMHumanBoneName> = {
    [`${m}HandThumb1`]: `${h}ThumbMetacarpal` as VRMHumanBoneName,
    [`${m}HandThumb2`]: `${h}ThumbProximal` as VRMHumanBoneName,
    [`${m}HandThumb3`]: `${h}ThumbDistal` as VRMHumanBoneName,
  };
  for (const [mix, vrm] of [["Index", "Index"], ["Middle", "Middle"], ["Ring", "Ring"], ["Pinky", "Little"]] as const)
    (["Proximal", "Intermediate", "Distal"] as const).forEach((seg, i) => { out[`${m}Hand${mix}${i + 1}`] = `${h}${vrm}${seg}` as VRMHumanBoneName; });
  return out;
}

/** Finds humanoid bones by Mixamo naming (with or without the "mixamorig:"/"mixamorig_" prefix). */
export function mixamoBones(root: THREE.Object3D) {
  const out: Partial<Record<VRMHumanBoneName, THREE.Object3D>> = {};
  root.traverse((o) => {
    const key = o.name.replace(/^mixamorig[:_]?/, "");
    const human = MIXAMO_TO_HUMANOID[key];
    if (human && !out[human] && (o as THREE.Bone).isBone) out[human] = o;
  });
  return out;
}

export function loadVrmTemplate(url: string): Promise<VrmTemplate> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(url);
      const vrm = (gltf.userData.vrm as VRM | undefined) ?? null;
      const scene = vrm?.scene ?? gltf.scene;
      // embedded clips (e.g. a generator's preview animation) are ignored: the office drives the rig
      scene.updateMatrixWorld(true);
      const nodes: Partial<Record<VRMHumanBoneName, THREE.Object3D>> = {};
      if (vrm) {
        for (const name of Object.keys(vrm.humanoid.humanBones) as VRMHumanBoneName[]) {
          const node = vrm.humanoid.getRawBoneNode(name);
          if (node) nodes[name] = node;
        }
      } else Object.assign(nodes, mixamoBones(scene));
      const hips = nodes.hips;
      if (!hips) throw new Error(`${url}: no humanoid rig found (expected a VRM 1.0 humanoid or Mixamo bone names)`);
      const bones: VrmTemplate["bones"] = {};
      for (const [name, node] of Object.entries(nodes) as [VRMHumanBoneName, THREE.Object3D][]) {
        const parentWorld = new THREE.Quaternion();
        node.parent?.getWorldQuaternion(parentWorld);
        bones[name] = { node: node.name, rest: node.quaternion.clone(), parentWorld, restPos: node.position.clone() };
      }
      const hipsWorld = hips.getWorldPosition(new THREE.Vector3());
      const box = new THREE.Box3().setFromObject(scene);
      const hipsParentInv = new THREE.Matrix3().setFromMatrix4(hips.parent?.matrixWorld ?? new THREE.Matrix4()).invert();
      return {
        url,
        kind: vrm ? "vrm" : "glb",
        scene,
        vrm,
        footY: box.min.y,
        hipsParentInv,
        bones,
        hipsHeight: hipsWorld.y - box.min.y,
        height: box.max.y - box.min.y,
        clips: new Map(),
      } satisfies VrmTemplate;
    })();
    cache.set(url, p);
  }
  return p;
}

export type Palette = Partial<Record<"hair" | "top" | "bottom" | "shoes" | "eyes" | "skin", string>>;

/** Material-name patterns (VRoid naming) → palette slot. */
const SLOTS: [RegExp, keyof Palette][] = [
  [/HAIR/i, "hair"],
  [/Tops|TOP/i, "top"],
  [/Bottoms|BOTTOM/i, "bottom"],
  [/Shoes|SHOE/i, "shoes"],
  [/EyeIris/i, "eyes"],
  [/SKIN/i, "skin"],
];

type Tintable = THREE.Material & { color?: THREE.Color; shadeColorFactor?: THREE.Color; outlineWidthFactor?: number; isOutline?: boolean };

/** Clone a template for one employee (shared geometry/textures, cloned + tinted materials). */
/** `outfitMap` replaces the base-colour texture (daily outfits, same UVs — see outfits.ts). */
export function instantiate(t: VrmTemplate, palette: Palette, opts: { outlines: boolean; outfitMap?: THREE.Texture | null }) {
  const root = cloneSkinned(t.scene) as THREE.Group;
  const matCache = new Map<THREE.Material, THREE.Material>();
  const morphMeshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false; // skinned bounds don't follow animation
    mesh.castShadow = true;
    if (mesh.morphTargetDictionary && Object.keys(mesh.morphTargetDictionary).some((k) => k.includes("Fcl_"))) morphMeshes.push(mesh);
    const swap = (m: THREE.Material) => {
      let c = matCache.get(m);
      if (!c) {
        c = m.clone() as Tintable;
        const slot = SLOTS.find(([re]) => re.test(m.name))?.[1];
        const tint = slot ? palette[slot] : undefined;
        const tm = c as Tintable;
        if (tint && tm.color) {
          tm.color = tm.color.clone().multiply(new THREE.Color(tint));
          if (tm.shadeColorFactor) tm.shadeColorFactor = tm.shadeColorFactor.clone().multiply(new THREE.Color(tint));
        }
        if (!opts.outlines && "outlineWidthFactor" in tm) tm.outlineWidthFactor = 0;
        // Generated (non-VRM) characters have tightly packed UV-island atlases: mipmapping blended
        // neighbouring islands (white shirt/skin next to a dark suit) into bright streaks along every
        // seam. Sampling the full-resolution texture only removes that; verified visually.
        const std = c as THREE.MeshStandardMaterial;
        if (t.kind === "glb" && std.isMeshStandardMaterial) {
          if (opts.outfitMap && std.map) std.map = opts.outfitMap;
          for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap]) {
            if (!tex) continue;
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.needsUpdate = true;
          }
        }
        // MToon outlines are a second material pass over the whole mesh: with outlines off, skip that
        // pass entirely (invisible materials are not drawn) instead of drawing it at zero width.
        if (!opts.outlines && (m as Tintable).isOutline) tm.visible = false;
        matCache.set(m, c);
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return { root, morphMeshes, constraints: t.vrm ? cloneConstraints(t.vrm, root) : null };
}

/**
 * VRM node constraints (twist/roll/aim helper bones — e.g. sleeves following the arms) are bound to
 * the template's nodes. Re-create them on the clone by node name; call `.update()` after the mixer.
 */
function cloneConstraints(vrm: VRM, root: THREE.Object3D) {
  const src = vrm.nodeConstraintManager;
  if (!src) return null;
  const byName = new Map<string, THREE.Object3D>();
  root.traverse((o) => byName.set(o.name, o));
  const mgr = new VRMNodeConstraintManager();
  for (const c of src.constraints) {
    const dst = byName.get(c.destination.name), s = byName.get(c.source.name);
    if (!dst || !s) continue;
    let n;
    if (c instanceof VRMRollConstraint) {
      n = new VRMRollConstraint(dst, s);
      n.rollAxis = c.rollAxis;
    } else if (c instanceof VRMAimConstraint) {
      n = new VRMAimConstraint(dst, s);
      n.aimAxis = c.aimAxis;
    } else if (c instanceof VRMRotationConstraint) n = new VRMRotationConstraint(dst, s);
    else continue;
    n.weight = c.weight;
    mgr.addConstraint(n);
  }
  root.updateMatrixWorld(true);
  mgr.setInitState();
  return mgr;
}

/** Sets a VRoid face morph (e.g. "Fcl_EYE_Close", "Fcl_MTH_A") on all face meshes. */
export function setMorph(meshes: THREE.Mesh[], key: string, value: number) {
  for (const m of meshes) {
    const dict = m.morphTargetDictionary!;
    const idx = dict[key] ?? dict[`Face_Blendshape.${key}`] ?? Object.entries(dict).find(([k]) => k.endsWith(key))?.[1];
    if (idx != null && m.morphTargetInfluences) m.morphTargetInfluences[idx] = value;
  }
}
