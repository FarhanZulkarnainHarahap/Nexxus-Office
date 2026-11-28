import * as THREE from "three";
import { marbleTexture, woodTexture } from "./textures";

/**
 * Shared material instances (one per look) so hundreds of furniture meshes reuse a handful of
 * materials — important for draw-call batching and memory.
 */
let lib: ReturnType<typeof build> | null = null;

function build() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  return {
    oak: std({ map: woodTexture("oak"), roughness: 0.5 }),
    walnut: std({ map: woodTexture("walnut"), roughness: 0.45 }),
    marble: std({ map: marbleTexture(), roughness: 0.3 }),
    whiteLaminate: std({ color: "#ecebf2", roughness: 0.4 }),
    darkLaminate: std({ color: "#2b2540", roughness: 0.45 }),
    blackMetal: std({ color: "#1d1b24", roughness: 0.35, metalness: 0.8 }),
    steel: std({ color: "#b8b6c4", roughness: 0.25, metalness: 0.9 }),
    chrome: std({ color: "#e8e6f0", roughness: 0.08, metalness: 1 }),
    meshFabric: std({ color: "#2a2638", roughness: 0.9 }),
    fabricPurple: std({ color: "#5b4596", roughness: 0.92 }),
    fabricGrey: std({ color: "#8d8a99", roughness: 0.95 }),
    fabricCream: std({ color: "#d9d2c4", roughness: 0.95 }),
    leather: std({ color: "#3b2a24", roughness: 0.55 }),
    plasticBlack: std({ color: "#141318", roughness: 0.5 }),
    plasticWhite: std({ color: "#f1f0f5", roughness: 0.45 }),
    screen: std({ color: "#0d0b18", emissive: new THREE.Color("#7c6cf0"), emissiveIntensity: 0.55, roughness: 0.2 }),
    screenOff: std({ color: "#0b0a12", roughness: 0.15, metalness: 0.2 }),
    ceramic: std({ color: "#e9e4dc", roughness: 0.35 }),
    terracotta: std({ color: "#b8694a", roughness: 0.8 }),
    soil: std({ color: "#3a2a1e", roughness: 1 }),
    leaf: std({ color: "#3f7a3a", roughness: 0.7, side: THREE.DoubleSide }),
    leafDark: std({ color: "#2c5a2c", roughness: 0.7, side: THREE.DoubleSide }),
    felt: std({ color: "#1f6f53", roughness: 0.95 }),
    whiteboard: std({ color: "#fbfbfd", roughness: 0.12 }),
    lampShade: std({ color: "#f6ecd8", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0.6, roughness: 0.8, side: THREE.DoubleSide }),
    ledBlue: std({ color: "#111", emissive: new THREE.Color("#60a5fa"), emissiveIntensity: 2 }),
    ledGreen: std({ color: "#111", emissive: new THREE.Color("#22c55e"), emissiveIntensity: 2 }),
    accentPurple: std({ color: "#8b5cf6", emissive: new THREE.Color("#8b5cf6"), emissiveIntensity: 0.9, roughness: 0.3 }),
    rugRed: std({ color: "#7a2f3a", roughness: 1 }),
    rugGold: std({ color: "#c9a04a", roughness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#d8d2ff", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.4, depthWrite: false }),
    frame: std({ color: "#34303d", roughness: 0.3, metalness: 0.8 }),
    baseboard: std({ color: "#2b211c", roughness: 0.5 }),
    outlet: std({ color: "#f2f1f5", roughness: 0.4 }),
    frosted: new THREE.MeshPhysicalMaterial({ color: "#efeaff", roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }),
    wall: std({ color: "#d6d0e3", roughness: 0.92, envMapIntensity: 0.5 }),
    wallAccent: std({ color: "#3b2f63", roughness: 0.8 }),
    wallCap: std({ color: "#2b2342", roughness: 0.6 }),
    slabSide: std({ color: "#3a2f5c", roughness: 0.8 }),
    slabSideDark: std({ color: "#2a2146", roughness: 0.8 }),
  };
}

export function materials() {
  lib ??= build();
  return lib;
}

export type MaterialKey = keyof ReturnType<typeof build>;
