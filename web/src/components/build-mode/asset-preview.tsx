"use client";

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { Bounds, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { AssetModel } from "@/three/furniture/GlbModel";
import type { FurnitureAsset } from "@/types/api";

/** Live 3D preview of the actual GLB for the selected catalog item. */
export default function AssetPreview({ asset }: { asset: FurnitureAsset }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [2.2, 1.6, 2.6], fov: 35 }} gl={{ alpha: true, antialias: true }} frameloop="always">
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 5, 4]} intensity={2} />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-4, 1, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} color="#c4b5fd" />
      </Environment>
      <Suspense fallback={null}>
        <Bounds fit clip observe margin={1.15}>
          <AssetModel key={asset.id} asset={asset} assetId={asset.id} full />
        </Bounds>
      </Suspense>
      <OrbitControls autoRotate autoRotateSpeed={2.5} enableZoom={false} enablePan={false} makeDefault />
    </Canvas>
  );
}
