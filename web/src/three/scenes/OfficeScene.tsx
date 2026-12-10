"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { AdaptiveDpr, Environment, Lightformer, PerformanceMonitor, useGLTF } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { Copy, Move, Palette, RotateCw, Trash2 } from "lucide-react";
import { useUI } from "@/stores/ui";
import { useBuildHistory } from "@/stores/build-history";
import { useEmployees, useFurniture, useLayout } from "@/services/queries";
import { useBuildActions } from "@/hooks/useBuildActions";
import type { Employee, Floor, FurnitureAsset, OfficeLayout, OfficeObject } from "@/types/api";
import { OverlayContext, OverlayHtml } from "../systems/overlay";
import { World } from "../world/World";
import { RoomDressing } from "./RoomDressing";
import { ElevatorDoors } from "./ElevatorDoors";
import { daylight } from "../world/daylight";
import { useDaylightClock } from "@/hooks/useDaylightClock";
import { FloorShell } from "./Architecture";
import { AssetModel, InstancedGlb, preloadAssets, resolveTints, useLodUrl } from "../furniture/GlbModel";
import { CharacterLayer } from "../characters/CharacterLayer";
import { ModelBoundary } from "../ModelBoundary";
import { PerfProbe } from "../systems/perf-probe";
import { AmbientClock } from "../systems/AmbientClock";
import { CameraRig } from "../cameras/CameraRig";
import { snap, snapToWall, surfaceHeightAt, validatePlacement } from "../systems/placement";

const graphicsProfiles = {
  low: { dpr: [0.75, 1] as [number, number], shadows: false, shadowMap: 512, ao: false, bloom: false, downlights: false, instancing: true },
  medium: { dpr: [1, 1.25] as [number, number], shadows: true, shadowMap: 1024, ao: false, bloom: true, downlights: true, instancing: true },
  high: { dpr: [1, 1.5] as [number, number], shadows: true, shadowMap: 2048, ao: true, bloom: true, downlights: true, instancing: true },
  ultra: { dpr: [1, 2] as [number, number], shadows: true, shadowMap: 4096, ao: true, bloom: true, downlights: true, instancing: true },
};

/** Repeated, untinted assets at or above this count render as InstancedMeshes. */
const INSTANCE_MIN = 2;

// ───────────────────────── Lighting ─────────────────────────

function Lighting({ night, hour, shadowMap, shadows }: { night: boolean; hour: number; shadowMap: number; shadows: boolean }) {
  // Sun, sky light and colour follow the day–night model (pinned day/night use fixed hours).
  const d = daylight(hour);
  return (
    <>
      <hemisphereLight args={[d.hemiSky, d.hemiGround, d.hemiIntensity]} />
      <directionalLight
        position={d.sunPosition}
        intensity={d.sunIntensity}
        color={d.sunColor}
        castShadow={shadows}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={80}
      />
      {/* Local studio environment (no network HDRI) — soft panels for realistic reflections on glass, metal and lacquer. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={night ? 0.35 : 1.2} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[20, 12, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={night ? 0.3 : 1.1} position={[-10, 3, 0]} rotation-y={Math.PI / 2} scale={[16, 4, 1]} color="#d9ccff" />
        <Lightformer form="rect" intensity={night ? 0.6 : 0.9} position={[10, 3, 6]} rotation-y={-Math.PI / 2} scale={[16, 4, 1]} color="#ffe2bf" />
        <Lightformer form="ring" intensity={night ? 2.5 : 1.2} position={[0, 2, -10]} scale={4} color="#8b5cf6" />
      </Environment>
    </>
  );
}

// ───────────────────────── Selection ─────────────────────────

function SelectionBox({ obj, asset, color }: { obj: OfficeObject; asset: FurnitureAsset; color: string }) {
  const geo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(asset.width + 0.06, asset.height + 0.04, asset.depth + 0.06)), [asset]);
  return (
    <group position={[obj.x, obj.y, obj.z]} rotation={[0, obj.rotationY, 0]} scale={obj.scale}>
      <lineSegments geometry={geo} position={[0, asset.height / 2, 0]}>
        <lineBasicMaterial color={color} toneMapped={false} />
      </lineSegments>
    </group>
  );
}

function ObjectToolbar({ obj, asset, actions }: {
  obj: OfficeObject;
  asset: FurnitureAsset;
  actions: { rotate: () => void; move: () => void; duplicate: () => void; remove: () => void; material: (slot: string, choice: string) => void };
}) {
  const [palette, setPalette] = useState(false);
  const btn = "flex size-7 items-center justify-center rounded-md text-[#d9d3f5] hover:bg-[#8b5cf6]/30 hover:text-white";
  return (
    <OverlayHtml position={[obj.x, obj.y + asset.height + 0.5, obj.z]} center zIndexRange={[30, 0]}>
      <div className="flex flex-col items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex gap-0.5 rounded-lg border border-[#8b5cf6]/50 bg-[#151225]/90 p-0.5 shadow-xl backdrop-blur-md">
          <button className={btn} title="Move" onClick={actions.move}><Move className="size-3.5" /></button>
          <button className={btn} title="Rotate 90° (R)" onClick={actions.rotate}><RotateCw className="size-3.5" /></button>
          <button className={btn} title="Duplicate" onClick={actions.duplicate}><Copy className="size-3.5" /></button>
          {asset.materialOptions?.length > 0 && <button className={btn} title="Materials" onClick={() => setPalette((p) => !p)}><Palette className="size-3.5" /></button>}
          <button className={`${btn} hover:!bg-[#ef4444]/30`} title="Delete (Del)" onClick={actions.remove}><Trash2 className="size-3.5" /></button>
        </div>
        {palette &&
          asset.materialOptions.map((opt) => (
            <div key={opt.slot} className="flex items-center gap-1 rounded-lg border border-[#8b5cf6]/40 bg-[#151225]/90 px-2 py-1 text-[10px] text-[#d9d3f5]">
              <span className="mr-1">{opt.label}</span>
              {opt.choices.map((c) => (
                <button
                  key={c.id}
                  title={c.id}
                  onClick={() => actions.material(opt.slot, c.id)}
                  className={`size-4 rounded-full border ${obj.materials?.[opt.slot] === c.id || (!obj.materials?.[opt.slot] && c.tint === "#ffffff") ? "border-white" : "border-white/20"}`}
                  style={{ background: c.tint === "#ffffff" ? "linear-gradient(135deg,#d6cfc4,#8a7f74)" : c.tint }}
                />
              ))}
            </div>
          ))}
      </div>
    </OverlayHtml>
  );
}

// ───────────────────────── Objects ─────────────────────────

/** Wall-mounted items hide when seen from behind (their wall is cut away), like Sims wall décor. */
function useWallDecorVisibility(ref: React.RefObject<THREE.Group | null>, obj: OfficeObject, wall: boolean) {
  const mode = useUI((s) => s.wallMode);
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g || !wall) return;
    if (mode === "up") {
      g.visible = true;
      return;
    }
    const fx = Math.sin(obj.rotationY), fz = Math.cos(obj.rotationY);
    g.visible = (camera.position.x - obj.x) * fx + (camera.position.z - obj.z) * fz > 0;
  });
}

/** Ceiling fixtures only exist visually when ceilings are on and the camera is under the ceiling. */
function useCeilingVisibility(ref: React.RefObject<THREE.Group | null>, ceilingItem: boolean) {
  const on = useUI((s) => s.ceilings);
  useFrame(({ camera }) => {
    if (ref.current && ceilingItem) ref.current.visible = on && camera.position.y < 2.75;
  });
}

function SingleObject({ obj, asset, onSelect, onHover }: { obj: OfficeObject; asset: FurnitureAsset | undefined; onSelect: (id: string) => void; onHover: (id: string | null) => void }) {
  const tints = useMemo(() => resolveTints(asset, obj.materials), [asset, obj.materials]);
  const ref = useRef<THREE.Group>(null);
  useWallDecorVisibility(ref, obj, asset?.placement === "wall" && asset.id !== "elevator");
  // Flush ceiling fixtures only show inside rooms with ceilings on; hanging pendants (mounted low) are part of the
  // room's look from every camera.
  useCeilingVisibility(ref, asset?.placement === "ceiling" && (asset.placementRules?.mountHeight ?? 2.8) >= 2.2);
  return (
    <group
      ref={ref}
      position={[obj.x, obj.y, obj.z]}
      rotation={[0, obj.rotationY, 0]}
      scale={obj.scale}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect(obj.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(obj.id);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = "";
      }}
    >
      <Suspense fallback={null}>
        <AssetModel asset={asset} assetId={obj.assetId} tints={tints} />
      </Suspense>
    </group>
  );
}

function InstancedAsset({ asset, objects, onSelect, onHover }: { asset: FurnitureAsset; objects: OfficeObject[]; onSelect: (id: string) => void; onHover: (id: string | null) => void }) {
  const url = useLodUrl(asset);
  if (!url) return null;
  // if the shared GLB fails, render the copies one by one (each falls back to its procedural model)
  const singles = objects.map((o) => <SingleObject key={o.id} obj={o} asset={asset} onSelect={onSelect} onHover={onHover} />);
  return (
    <ModelBoundary label={`instanced ${asset.id}`} resetKey={url} fallback={singles} onRetry={() => useGLTF.clear(url)}>
      <InstancedGlb url={url} objects={objects} onSelect={onSelect} onHover={onHover} />
    </ModelBoundary>
  );
}

function ObjectLayer({ objects, assets, hiddenId, instancing, onSelect, onHover }: {
  objects: OfficeObject[];
  assets: Map<string, FurnitureAsset>;
  hiddenId: string | null;
  instancing: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { instanced, single } = useMemo(() => {
    const groups = new Map<string, OfficeObject[]>();
    const single: OfficeObject[] = [];
    for (const o of objects) {
      if (o.id === hiddenId) continue;
      const a = assets.get(o.assetId);
      if (instancing && a?.modelUrl && a.placement !== "wall" && a.placement !== "ceiling" && !resolveTints(a, o.materials)) {
        const g = groups.get(a.id) ?? [];
        g.push(o);
        groups.set(a.id, g);
      } else single.push(o);
    }
    const instanced: [string, OfficeObject[]][] = [];
    for (const [id, list] of groups) {
      if (list.length >= INSTANCE_MIN) instanced.push([id, list]);
      else single.push(...list);
    }
    return { instanced, single };
  }, [objects, assets, hiddenId, instancing]);

  return (
    <>
      {instanced.map(([id, list]) => (
        <Suspense key={id} fallback={null}>
          <InstancedAsset asset={assets.get(id)!} objects={list} onSelect={onSelect} onHover={onHover} />
        </Suspense>
      ))}
      {single.map((o) => (
        <SingleObject key={o.id} obj={o} asset={assets.get(o.assetId)} onSelect={onSelect} onHover={onHover} />
      ))}
    </>
  );
}

// ───────────────────────── Build-mode placement ─────────────────────────

function PlacementLayer({ floor, assets, officeId }: { floor: Floor; assets: Map<string, FurnitureAsset>; officeId: string }) {
  const placingId = useUI((s) => s.placingAssetId);
  const rotation = useUI((s) => s.placingRotation);
  const gridSnap = useUI((s) => s.gridSnap);
  const startPlacing = useUI((s) => s.startPlacing);
  const movingId = useMovingId();
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = useBuildActions(officeId);
  const asset = placingId ? assets.get(placingId) : undefined;
  const moving = movingId ? floor.objects.find((o) => o.id === movingId) : undefined;

  const pose = useMemo(() => {
    if (!asset || !cursor) return null;
    const [x, z] = cursor;
    if (asset.placement === "wall") {
      const w = snapToWall(x, z, asset, floor);
      return { ...w, y: asset.placementRules?.mountHeight ?? 1.2 };
    }
    if (asset.placement === "surface") return { x, z, rotationY: rotation, y: surfaceHeightAt(x, z, floor.objects.filter((o) => o.id !== movingId), assets) };
    if (asset.placement === "ceiling") return { x, z, rotationY: rotation, y: asset.placementRules?.mountHeight ?? 2.8 - asset.height };
    return { x, z, rotationY: rotation, y: 0 };
  }, [asset, cursor, rotation, floor, assets, movingId]);

  const validity = useMemo(() => {
    if (!asset || !pose) return null;
    return validatePlacement({ x: pose.x, z: pose.z, rotationY: pose.rotationY, asset, ignoreId: movingId ?? undefined }, floor, floor.objects, assets);
  }, [asset, pose, floor, assets, movingId]);

  if (!asset) return null;

  const commit = async () => {
    if (!pose || !validity?.ok) return;
    setError(null);
    const roomId = floor.rooms.find((r) => Math.abs(pose.x - r.x) <= r.width / 2 && Math.abs(pose.z - r.z) <= r.depth / 2)?.id ?? null;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    try {
      if (moving) {
        await actions.update(moving, { x: r(pose.x), y: r(pose.y), z: r(pose.z), rotationY: pose.rotationY, roomId }, "Move object");
        setMovingId(null);
        startPlacing(null);
      } else {
        await actions.place({ floorId: floor.id, roomId, assetId: asset.id, x: r(pose.x), y: r(pose.y), z: r(pose.z), rotationY: pose.rotationY, materials: {} }, `Place ${asset.name}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Placement failed");
    }
  };

  const ok = validity?.ok && !error;
  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.03, 0]}
        onPointerMove={(e) => {
          e.stopPropagation();
          const s = gridSnap ? 0.25 : 0.01;
          setCursor([snap(e.point.x, s), snap(e.point.z, s)]);
          if (error) setError(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          void commit();
        }}
      >
        <planeGeometry args={[floor.width + 4, floor.depth + 4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {gridSnap && (
        <gridHelper args={[Math.max(floor.width, floor.depth), Math.max(floor.width, floor.depth) * 2, "#8b5cf6", "#3b2f63"]} position={[0, 0.02, 0]} />
      )}
      {pose && (
        <group position={[pose.x, pose.y, pose.z]} rotation={[0, pose.rotationY, 0]}>
          <Suspense fallback={null}>
            <AssetModel asset={asset} assetId={asset.id} ghost />
          </Suspense>
          <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[asset.width, asset.depth]} />
            <meshBasicMaterial color={ok ? "#22c55e" : "#ef4444"} transparent opacity={0.35} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0, asset.height / 2, 0]}>
            <boxGeometry args={[asset.width, asset.height, asset.depth]} />
            <meshBasicMaterial color={ok ? "#22c55e" : "#ef4444"} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
          </mesh>
          <OverlayHtml position={[0, asset.height + 0.35, 0]} center style={{ pointerEvents: "none" }}>
            <div className={`rounded-md px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-white ${ok ? "bg-[#151225]/85" : "bg-[#ef4444]/90"}`}>
              {ok ? `${asset.name} · ${asset.width.toFixed(2)}×${asset.depth.toFixed(2)}×${asset.height.toFixed(2)} m` : (error ?? validity?.reason)}
            </div>
          </OverlayHtml>
        </group>
      )}
    </>
  );
}

// Module-level "move" state (kept out of the global UI store on purpose).
let movingIdValue: string | null = null;
const movingListeners = new Set<() => void>();
function setMovingId(id: string | null) {
  movingIdValue = id;
  movingListeners.forEach((l) => l());
}
function useMovingId() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    movingListeners.add(l);
    return () => void movingListeners.delete(l);
  }, []);
  return movingIdValue;
}

// ───────────────────────── Employees ─────────────────────────

/** Selecting an employee anywhere (panel or 3D) switches to their floor and focuses the camera. */
function useEmployeeFocus(layout: OfficeLayout | undefined, employees: Employee[] | undefined) {
  const selected = useUI((s) => s.selectedEmployeeId);
  const setFloor = useUI((s) => s.setFloor);
  const camera = useUI((s) => s.camera);
  useEffect(() => {
    if (!selected || !layout) return;
    const e = employees?.find((x) => x.id === selected);
    if (!e?.workstationId) return;
    for (const f of layout.floors) {
      const desk = f.objects.find((o) => o.id === e.workstationId);
      if (desk) {
        if (useUI.getState().activeFloorLevel !== f.level) setFloor(f.level);
        camera("focus", [desk.x, 0, desk.z], 95);
        return;
      }
    }
  }, [selected, layout, employees, setFloor, camera]);
}

// ───────────────────────── Misc systems ─────────────────────────

function KeyboardShortcuts({ officeId, floor }: { officeId: string; floor: Floor | undefined }) {
  const actions = useBuildActions(officeId);
  const undo = useBuildHistory((s) => s.undo);
  const redo = useBuildHistory((s) => s.redo);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      const s = useUI.getState();
      if (e.key === "Escape") {
        s.startPlacing(null);
        setMovingId(null);
        s.selectObject(null);
      }
      const sel = floor?.objects.find((x) => x.id === s.selectedObjectId);
      if (e.key.toLowerCase() === "f" && sel) s.camera("focus", [sel.x, 0, sel.z]);
      if (!s.buildMode) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void (e.shiftKey ? redo() : undo());
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        void redo();
        return;
      }
      if (e.key.toLowerCase() === "r" && !e.ctrlKey) {
        if (s.placingAssetId) s.rotatePlacing();
        else if (sel) void actions.update(sel, { rotationY: (sel.rotationY + Math.PI / 2) % (Math.PI * 2) }, "Rotate object");
      }
      if ((e.key === "Delete" || e.key === "Backspace") && sel && !s.placingAssetId) {
        void actions.destroy(sel);
        s.selectObject(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, undo, redo, floor]);
  return null;
}

/** Drops the newly selected floor into place (Sims-style floor switch). */
function FloorTransition({ floorKey, children }: { floorKey: string; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    if (ref.current && !reduced) ref.current.position.y = -2.2;
  }, [floorKey, reduced]);
  useFrame((_, dt) => {
    const g = ref.current;
    if (g && Math.abs(g.position.y) > 0.001) g.position.y = THREE.MathUtils.damp(g.position.y, 0, 9, dt);
  });
  return <group ref={ref}>{children}</group>;
}

/** Measures real frame times and renderer counters (published to the stats overlay once a second). */
/** Post-processing chain (AO and bloom per graphics preset). */
function PostFX({ ao, bloom, night }: { ao: boolean; bloom: boolean; night: boolean }) {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {ao ? <N8AO aoRadius={0.55} intensity={1.8} distanceFalloff={0.6} halfRes quality="medium" /> : <></>}
      {bloom ? <Bloom intensity={night ? 0.7 : 0.25} luminanceThreshold={0.9} luminanceSmoothing={0.15} mipmapBlur /> : <></>}
      <SMAA />
      <Vignette offset={0.35} darkness={0.4} />
    </EffectComposer>
  );
}

// ───────────────────────── Scene ─────────────────────────

export default function OfficeScene() {
  const officeId = useUI((s) => s.officeId);
  const level = useUI((s) => s.activeFloorLevel);
  const night = useUI((s) => s.night);
  const sunHour = useUI((s) => s.sunHour);
  useDaylightClock();
  const graphics = useUI((s) => s.graphics);
  const buildMode = useUI((s) => s.buildMode);
  const characterLimit = useUI((s) => s.characterLimit);
  const selectedObjectId = useUI((s) => s.selectedObjectId);
  const hoveredObjectId = useUI((s) => s.hoveredObjectId);
  const selectedEmployeeId = useUI((s) => s.selectedEmployeeId);
  const selectObject = useUI((s) => s.selectObject);
  const hoverObject = useUI((s) => s.hoverObject);
  const selectEmployee = useUI((s) => s.selectEmployee);
  const startPlacing = useUI((s) => s.startPlacing);
  const camera = useUI((s) => s.camera);
  const selectedRoom = useUI((s) => s.selectedRoomId);
  const setSelectedRoom = useUI((s) => s.selectRoom);
  const preview = useUI((s) => s.previewObjects);
  const ceilings = useUI((s) => s.ceilings);
  const overview = useUI((s) => s.overview);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [degraded, setDegraded] = useState(false);

  const { data: layout } = useLayout(officeId ?? undefined);
  const { data: catalog } = useFurniture();
  const { data: employees } = useEmployees();
  const actions = useBuildActions(officeId ?? undefined);

  const assets = useMemo(() => new Map((catalog ?? []).map((a) => [a.id, a])), [catalog]);
  const floor = layout?.floors.find((f) => f.level === level) ?? layout?.floors[0];
  useEmployeeFocus(layout, employees);
  const profile = graphicsProfiles[degraded && graphics !== "low" ? "medium" : graphics];
  const movingId = useMovingId();

  // Warm the GLB cache for the whole office so floor switches are instant.
  useEffect(() => {
    if (!layout) return;
    preloadAssets(layout.floors.flatMap((f) => f.objects.map((o) => { const a = assets.get(o.assetId); return a?.lodUrls?.[0] ?? a?.modelUrl; })));
  }, [layout, assets]);

  const onSelectObject = useCallback(
    (id: string) => {
      if (useUI.getState().placingAssetId) return;
      selectObject(useUI.getState().selectedObjectId === id ? null : id);
    },
    [selectObject],
  );

  const selected = floor?.objects.find((o) => o.id === selectedObjectId);
  const hovered = buildMode ? floor?.objects.find((o) => o.id === hoveredObjectId) : undefined;

  return (
    <OverlayContext.Provider value={overlayRef}>
      <Canvas
        shadows={profile.shadows ? "percentage" : false}
        dpr={profile.dpr}
        gl={{ antialias: false, alpha: true, powerPreference: "high-performance", stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.AgXToneMapping;
          gl.toneMappingExposure = 1.2;
          gl.info.autoReset = false; // PerfProbe averages counters over 60 frames
        }}
        onPointerMissed={() => {
          selectObject(null);
          selectEmployee(null);
          setSelectedRoom(null);
        }}
      >
        <PerformanceMonitor onDecline={() => setDegraded(true)} onIncline={() => setDegraded(false)} />
        <AdaptiveDpr pixelated={false} />
        <PerfProbe />
        <AmbientClock />
        <CameraRig floorY={0} span={floor ? floor.width + floor.depth : 40} />
        <Lighting night={night} hour={sunHour} shadowMap={profile.shadowMap} shadows={profile.shadows} />
        {officeId && <KeyboardShortcuts officeId={officeId} floor={floor} />}

        {floor && layout && <World floors={layout.floors} active={floor} />}
        <ModelBoundary label="floor" resetKey={floor?.id}>
        <Suspense fallback={null}>
          {floor && (
            <FloorTransition floorKey={floor.id}>
              <group key={floor.id}>
                <FloorShell
                  floor={floor}
                  selectedRoomId={selectedRoom}
                  onSelectRoom={(id) => {
                    setSelectedRoom(id);
                    const r = floor.rooms.find((x) => x.id === id);
                    if (r) camera("focus", [r.x, 0, r.z], Math.min(110, 700 / Math.max(r.width, r.depth)));
                  }}
                  showLabels={!overview}
                  night={night}
                  downlights={profile.downlights}
                  ceilings={ceilings}
                />
                <ObjectLayer objects={floor.objects} assets={assets} hiddenId={movingId} instancing={profile.instancing} onSelect={onSelectObject} onHover={hoverObject} />
                <RoomDressing floor={floor} assets={assets} objects={floor.objects} />
                <ElevatorDoors objects={floor.objects} hiddenId={movingId} />
                {hovered && hovered.id !== selectedObjectId && assets.get(hovered.assetId) && <SelectionBox obj={hovered} asset={assets.get(hovered.assetId)!} color="#6d5bb0" />}
                {selected && assets.get(selected.assetId) && (
                  <>
                    <SelectionBox obj={selected} asset={assets.get(selected.assetId)!} color="#a78bfa" />
                    {buildMode && (
                      <ObjectToolbar
                        obj={selected}
                        asset={assets.get(selected.assetId)!}
                        actions={{
                          rotate: () => void actions.update(selected, { rotationY: (selected.rotationY + Math.PI / 2) % (Math.PI * 2) }, "Rotate object"),
                          move: () => {
                            setMovingId(selected.id);
                            startPlacing(selected.assetId);
                          },
                          duplicate: () => startPlacing(selected.assetId),
                          remove: () => {
                            void actions.destroy(selected);
                            selectObject(null);
                          },
                          material: (slot, choice) => void actions.update(selected, { materials: { ...selected.materials, [slot]: choice } }, "Change material"),
                        }}
                      />
                    )}
                  </>
                )}
                {!buildMode && layout && employees && (
                  <CharacterLayer
                    layout={layout}
                    floor={floor}
                    assets={assets}
                    employees={employees}
                    limit={characterLimit}
                    outlines={graphics === "high" || graphics === "ultra"}
                    selectedId={selectedEmployeeId}
                    onSelect={(id) => selectEmployee(selectedEmployeeId === id ? null : id)}
                  />
                )}
                {preview?.map((o, i) => (
                  <group key={`pv${i}`} position={[o.x, o.y, o.z]} rotation={[0, o.rotationY, 0]}>
                    <Suspense fallback={null}>
                      <AssetModel asset={assets.get(o.assetId)} assetId={o.assetId} ghost />
                    </Suspense>
                  </group>
                ))}
                {buildMode && officeId && <PlacementLayer floor={floor} assets={assets} officeId={officeId} />}
              </group>
            </FloorTransition>
          )}
        </Suspense>
        </ModelBoundary>

        <PostFX ao={profile.ao} bloom={profile.bloom} night={night} />
      </Canvas>
      <div ref={overlayRef} className="pointer-events-none absolute inset-0 overflow-hidden [&_button]:pointer-events-auto" />
    </OverlayContext.Provider>
  );
}
