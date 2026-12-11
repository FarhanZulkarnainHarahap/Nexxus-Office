"use client";
/**
 * The living city around the HQ: generated layout (cityPlan), batched static geometry (cityGeometry),
 * instanced trees / signals / pedestrians, road-following traffic using the owner's vehicle GLBs (cityTraffic)
 * and an elevated monorail. Decorative only — never issues AI jobs or writes employee state.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { ModelBoundary } from "../ModelBoundary";
import { paintOnly } from "./vehiclePaint";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useUI } from "@/stores/ui";
import { dequantize } from "../furniture/GlbModel";
import { animateMaterial } from "../systems/ambient";
import { MONORAIL_Y, CURB_H, ROAD_W, STOP_OFFSET, rng, type CityPlan } from "./cityPlan";
import { FACADE, GeoBuilder, buildBuildings, buildGround, buildHQGrounds, buildProps, facadeTextures, signalPoles } from "./cityGeometry";
import { addVehicle, createBrakeTracker, createTrafficSim, signalState, stepTrafficSim, turnSignal, vehiclePose, type CityVehicle, type TrafficSim, type VehicleKind } from "./cityTraffic";
import { arrivalPath, canArrive, canDepart, departurePath, parkingLot, pullOutPath, segPose, type Seg } from "./parking";
import { routePose, type Point, type Route } from "./simulation";
import { buildCrossings, mayCross, onRoad, passedOnLoop, type Crossing } from "./crossings";

const VEHICLE_FILE: Record<VehicleKind | "monorail", string> = { 0: "suv", 1: "cargo-truck", 2: "bus", monorail: "monorail" };
/** Full-detail GLB near the office, the ~1.2k-triangle LOD1 in the city overview (see tools/assets/optimize/vehicles.mjs). */
const vehicleUrl = (kind: VehicleKind | "monorail", lod: boolean) => `/models/vehicles/${VEHICLE_FILE[kind]}${lod ? "-lod1" : ""}.glb`;
for (const k of [0, 1, 2, "monorail"] as const) for (const lod of [false, true]) useGLTF.preload(vehicleUrl(k, lod));
/** LOD1 in the city overview; on low/medium presets also everywhere except close-ups (camera lod 0). */
const useVehicleLod = () => useUI((s) => s.overview || ((s.graphics === "low" || s.graphics === "medium") && s.lod === 1));
const PAINT = ["#f2f2ef", "#2b2f36", "#b8bec6", "#b8392d", "#2f5d8a", "#e0b43c", "#3f6e4e", "#8a8f96", "#e9e4da"];
const TRUCK_PAINT = ["#f2f2ef", "#e37b2c", "#2f5d8a", "#d8d2c4"];
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), c3 = new THREE.Color();

function useNight() {
  return useUI((s) => s.night);
}

// ───────────────────────── static city ─────────────────────────

function Buildings({ plan }: { plan: CityPlan }) {
  const night = useNight();
  const { walls, roofs } = useMemo(() => buildBuildings(plan), [plan]);
  const geos = useMemo(() => Object.entries(walls).filter(([, b]) => !b.empty).map(([style, b]) => [style as keyof typeof FACADE, b.build()] as const), [walls]);
  const roofGeo = useMemo(() => roofs.build(), [roofs]);
  const mats = useMemo(() => Object.fromEntries(geos.map(([style]) => {
    const [map, emissiveMap] = facadeTextures(style);
    return [style, new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, vertexColors: true, roughness: style === "glass" ? 0.35 : 0.85, metalness: style === "glass" ? 0.25 : 0 })];
  })), [geos]);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), []);
  useEffect(() => () => { geos.forEach(([, g]) => g.dispose()); roofGeo.dispose(); Object.values(mats).forEach((m) => { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }); roofMat.dispose(); }, [geos, roofGeo, mats, roofMat]);
  return (
    <group name="city-buildings">
      {geos.map(([style, g]) => <mesh key={style} geometry={g} material={mats[style]} material-emissiveIntensity={night ? 1.1 : 0} receiveShadow />)}
      <mesh geometry={roofGeo} material={roofMat} receiveShadow />
    </group>
  );
}

function Ground({ plan, hqW, hqD }: { plan: CityPlan; hqW: number; hqD: number }) {
  const ground = useMemo(() => buildGround(plan), [plan]);
  const hq = useMemo(() => buildHQGrounds(plan, hqW, hqD), [plan, hqW, hqD]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), []);
  useEffect(() => () => { ground.dispose(); hq.dispose(); mat.dispose(); }, [ground, hq, mat]);
  return (
    <group name="city-ground">
      <mesh geometry={ground} material={mat} receiveShadow />
      <mesh geometry={hq} material={mat} receiveShadow />
    </group>
  );
}

function Props({ plan }: { plan: CityPlan }) {
  const night = useNight();
  const { props, heads } = useMemo(() => buildProps(plan), [plan]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), []);
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0, toneMapped: false }), []);
  useEffect(() => () => { props.dispose(); heads.dispose(); mat.dispose(); headMat.dispose(); }, [props, heads, mat, headMat]);
  return (
    <group name="city-props">
      <mesh geometry={props} material={mat} castShadow receiveShadow />
      <mesh geometry={heads} material={headMat} material-emissiveIntensity={night ? 2.2 : 0} />
    </group>
  );
}

function Trees({ plan }: { plan: CityPlan }) {
  const trunk = useRef<THREE.InstancedMesh>(null), round = useRef<THREE.InstancedMesh>(null), cone = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(() => {
    const crown = new THREE.IcosahedronGeometry(1.9, 1);
    crown.scale(1, 0.9, 1);
    const c1 = new THREE.ConeGeometry(1.7, 2.6, 7), c2 = new THREE.ConeGeometry(1.25, 2.1, 7);
    c1.translate(0, 1.3, 0); c2.translate(0, 2.6, 0);
    const coneG = new THREE.BufferGeometry();
    const merged = [c1, c2].map((g) => g.toNonIndexed());
    const pos = new Float32Array(merged.reduce((n, g) => n + g.attributes.position!.array.length, 0));
    let o = 0;
    for (const g of merged) { pos.set(g.attributes.position!.array as Float32Array, o); o += g.attributes.position!.array.length; }
    coneG.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    coneG.computeVertexNormals();
    const t = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6);
    t.translate(0, 1.1, 0);
    return { crown, cone: coneG, trunk: t };
  }, []);
  const mat = useMemo(() => ({ leaf: animateMaterial(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, flatShading: true }), "sway"), bark: new THREE.MeshStandardMaterial({ color: "#6e5440", roughness: 0.9 }) }), []);
  const { rounds, cones } = useMemo(() => ({ rounds: plan.trees.filter((t) => t.kind === "round"), cones: plan.trees.filter((t) => t.kind === "cone") }), [plan]);
  useLayoutEffect(() => {
    const base = CURB_H;
    plan.trees.forEach((t, i) => {
      m4.compose(v3.set(t.x, base, t.z), q.identity(), s3.setScalar(t.scale));
      trunk.current?.setMatrixAt(i, m4);
    });
    const leaf = ["#4f8a4a", "#5f9a4d", "#6fa851", "#3f7a48", "#7cad5a"];
    rounds.forEach((t, i) => {
      m4.compose(v3.set(t.x, base + 2.2 * t.scale + 1.2 * t.scale, t.z), q.setFromAxisAngle(up, t.tint * 6), s3.setScalar(t.scale));
      round.current?.setMatrixAt(i, m4);
      round.current?.setColorAt(i, c3.set(leaf[Math.floor(t.tint * leaf.length) % leaf.length]!));
    });
    cones.forEach((t, i) => {
      m4.compose(v3.set(t.x, base + 1.4 * t.scale, t.z), q.setFromAxisAngle(up, t.tint * 6), s3.setScalar(t.scale));
      cone.current?.setMatrixAt(i, m4);
      cone.current?.setColorAt(i, c3.set(t.tint < 0.5 ? "#3d6e45" : "#4a7d4c"));
    });
    for (const r of [trunk, round, cone]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [plan, rounds, cones]);
  useEffect(() => () => { Object.values(geos).forEach((g) => g.dispose()); mat.leaf.dispose(); mat.bark.dispose(); }, [geos, mat]);
  return (
    <group name="city-trees">
      <instancedMesh ref={trunk} args={[geos.trunk, mat.bark, plan.trees.length]} castShadow />
      <instancedMesh ref={round} args={[geos.crown, mat.leaf, Math.max(1, rounds.length)]} count={rounds.length} castShadow />
      <instancedMesh ref={cone} args={[geos.cone, mat.leaf, Math.max(1, cones.length)]} count={cones.length} castShadow />
    </group>
  );
}

// ───────────────────────── signals ─────────────────────────

function Signals({ plan, clock }: { plan: CityPlan; clock: { current: number } }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const heads = useMemo(() => plan.junctions.flatMap((j) => signalPoles(j).map((p) => ({ j, p }))), [plan]);
  const geo = useMemo(() => new THREE.SphereGeometry(0.13, 10, 8), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), []);
  const last = useRef<string[]>([]);
  useLayoutEffect(() => {
    heads.forEach(({ p }, i) => {
      for (let k = 0; k < 3; k++) {
        // Lights face the approaching traffic: offset against the travel direction.
        m4.makeTranslation(p.hx - p.dir[0] * 0.24, CURB_H + 3.2 + 1.0 - k * 0.36, p.hz - p.dir[1] * 0.24);
        ref.current?.setMatrixAt(i * 3 + k, m4);
        ref.current?.setColorAt(i * 3 + k, c3.set("#1b1d20"));
      }
    });
    if (ref.current) { ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }
  }, [heads]);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let dirty = false;
    heads.forEach(({ j, p }, i) => {
      const st = signalState(j, p.axis, clock.current);
      if (last.current[i] === st) return;
      last.current[i] = st;
      dirty = true;
      mesh.setColorAt(i * 3, c3.set(st === "red" ? "#ff3b30" : "#3a1512"));
      mesh.setColorAt(i * 3 + 1, c3.set(st === "yellow" ? "#ffc21a" : "#3a2e10"));
      mesh.setColorAt(i * 3 + 2, c3.set(st === "green" ? "#33e07a" : "#0f2a1a"));
    });
    if (dirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <instancedMesh ref={ref} args={[geo, mat, heads.length * 3]} />;
}

// ───────────────────────── vehicles ─────────────────────────

/**
 * The baked vehicle GLBs face −Z: tools/assets/optimize/vehicles.mjs assumed the Meshy sources' nose was
 * at +X, but it is at −X, so after its +X→+Z turn every SUV, truck and bus had its nose at −Z and drove
 * backwards (headlights on the tail). Turning the geometry half a circle here restores the convention
 * everything else uses: nose at +Z, right side at −X (traffic yaw, parking, lamp layout).
 */
const VEHICLE_MODEL_TURN = Math.PI;

/** A vehicle GLB as a single float geometry (node transforms baked, nose at +Z) + its material. */
function useVehicleMesh(url: string) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    let found: THREE.Mesh | undefined;
    scene.traverse((o) => { if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh; });
    if (!found) return null;
    const geometry = dequantize(found.geometry).applyMatrix4(found.matrixWorld).rotateY(VEHICLE_MODEL_TURN);
    geometry.computeBoundingSphere();
    const material = (found.material as THREE.MeshStandardMaterial).clone();
    // vertex-coloured models: the per-car paint colour must not tint tyres, glass and trim
    if (geometry.getAttribute("color")) paintOnly(material, THREE.ShaderChunk.color_vertex);
    return { geometry, material };
  }, [scene]);
}

// Vehicle lamps: [x across width (fraction of half-width), height fraction, front(1)/rear(-1), size]
const HEAD_Y: Record<VehicleKind, number> = { 0: 0.38, 1: 0.25, 2: 0.2 };
type LampSlot = "head" | "tail" | "indFront" | "indRear";
/** Local lamp matrices per vehicle kind from the model's bounding box (models drive along +Z, right = −X). */
function lampLayout(geometry: THREE.BufferGeometry, kind: VehicleKind) {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!;
  const w = b.max.x - b.min.x, h = b.max.y - b.min.y, cx = (b.max.x + b.min.x) / 2;
  const y = b.min.y + h * HEAD_Y[kind];
  const at = (x: number, yy: number, z: number, sx: number, sy: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, yy, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, 0.04));
  const side = (s: number, f: number) => cx + s * f * w * 0.5;
  return {
    head: [-1, 1].map((s) => at(side(s, 0.72), y, b.max.z + 0.01, 0.24, 0.1)),
    tail: [-1, 1].map((s) => at(side(s, 0.74), y + h * 0.05, b.min.z - 0.01, 0.2, 0.09)),
    // index 0 = right side (−X), 1 = left side (+X)
    indFront: [-1, 1].map((s) => at(side(s, 0.92), y, b.max.z - 0.02, 0.08, 0.07)),
    indRear: [-1, 1].map((s) => at(side(s, 0.92), y + h * 0.05, b.min.z - 0.02, 0.08, 0.07)),
    pool: new THREE.Matrix4().compose(new THREE.Vector3(cx, 0.04, b.max.z + 3.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(Math.max(2.4, w * 1.1), 6, 1)),
  } satisfies Record<LampSlot, THREE.Matrix4[]> & { pool: THREE.Matrix4 };
}

const LAMP = {
  headNight: new THREE.Color(3.2, 3.0, 2.6), headDay: new THREE.Color(0.95, 0.95, 0.9),
  tailNight: new THREE.Color(1.5, 0.06, 0.05), tailDay: new THREE.Color(0.55, 0.04, 0.05), brake: new THREE.Color(4.2, 0.2, 0.12),
  indicator: new THREE.Color(3.6, 1.5, 0.08),
};

/** Soft radial light pool texture for headlight beams on the road (additive, night only). */
function poolTexture() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 112, 4, 32, 70, 70);
  grad.addColorStop(0, "rgba(255,240,210,0.9)");
  grad.addColorStop(0.55, "rgba(255,230,190,0.25)");
  grad.addColorStop(1, "rgba(255,230,190,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const lampM = new THREE.Matrix4();

function Traffic({ sim, count, clock }: { sim: TrafficSim; count: number; clock: { current: number } }) {
  const lod = useVehicleLod();
  const suv = useVehicleMesh(vehicleUrl(0, lod)), truck = useVehicleMesh(vehicleUrl(1, lod)), bus = useVehicleMesh(vehicleUrl(2, lod));
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const lampRef = useRef<THREE.InstancedMesh>(null), poolRef = useRef<THREE.InstancedMesh>(null);
  const brakes = useMemo(() => createBrakeTracker(), []);
  const acc = useRef(0);
  const cap = Math.max(4, count + 8);
  const meshes = [suv, truck, bus];
  const layouts = useMemo(() => meshes.map((m, k) => (m ? lampLayout(m.geometry, k as VehicleKind) : null)), [suv, truck, bus]); // eslint-disable-line react-hooks/exhaustive-deps
  const lamp = useMemo(() => ({ geo: new THREE.BoxGeometry(1, 1, 1), mat: new THREE.MeshBasicMaterial({ toneMapped: false }) }), []);
  const pool = useMemo(() => ({ geo: new THREE.PlaneGeometry(1, 1), mat: new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }) }), []);
  useEffect(() => () => { lamp.geo.dispose(); lamp.mat.dispose(); pool.geo.dispose(); pool.mat.map?.dispose(); pool.mat.dispose(); }, [lamp, pool]);
  useFrame((_, dt) => {
    const t0 = sim.t;
    acc.current += Math.min(dt, 0.25);
    while (acc.current >= 0.05) { stepTrafficSim(sim, 0.05); acc.current -= 0.05; }
    clock.current = sim.t;
    brakes.update(sim, sim.t - t0);
    const night = useUI.getState().night;
    const lamps = lampRef.current, pools = poolRef.current;
    const n = [0, 0, 0];
    let nl = 0, np = 0;
    const put = (m: THREE.Matrix4, color: THREE.Color) => {
      if (!lamps || nl >= lamps.instanceMatrix.count) return;
      lamps.setMatrixAt(nl, lampM.multiplyMatrices(m4, m));
      lamps.setColorAt(nl++, color);
    };
    for (const v of sim.vehicles) {
      const mesh = refs[v.kind]!.current;
      if (!mesh || n[v.kind]! >= cap) continue;
      const p = vehiclePose(sim, v);
      m4.compose(v3.set(p.x, 0, p.z), q.setFromAxisAngle(up, p.yaw), s3.set(1, 1, 1));
      const i = n[v.kind]!++;
      mesh.setMatrixAt(i, m4);
      if (v.kind !== 2) mesh.setColorAt(i, c3.set((v.kind === 1 ? TRUCK_PAINT : PAINT)[(v.paint ?? v.id) % (v.kind === 1 ? TRUCK_PAINT.length : PAINT.length)]!));
      const L = layouts[v.kind];
      if (!L) continue;
      for (const m of L.head) put(m, night ? LAMP.headNight : LAMP.headDay);
      const tail = brakes.braking(sim, v) ? LAMP.brake : night ? LAMP.tailNight : LAMP.tailDay;
      for (const m of L.tail) put(m, tail);
      const ind = turnSignal(sim, v);
      if (ind !== 0 && Math.floor(sim.t * 3 + (v.id % 5) * 0.2) % 2 === 0) {
        const k = ind === 1 ? 0 : 1;
        put(L.indFront[k]!, LAMP.indicator);
        put(L.indRear[k]!, LAMP.indicator);
      }
      if (night && pools && np < pools.instanceMatrix.count) pools.setMatrixAt(np++, lampM.multiplyMatrices(m4, L.pool));
    }
    refs.forEach((r, k) => {
      const mesh = r.current;
      if (!mesh) return;
      mesh.count = n[k]!;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    if (lamps) {
      lamps.count = nl;
      lamps.instanceMatrix.needsUpdate = true;
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    }
    if (pools) {
      pools.count = np;
      pools.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group name="city-traffic">
      {meshes.map((m, k) => m && (
        <instancedMesh key={`${k}${lod}`} ref={refs[k]} args={[m.geometry, m.material, cap]} frustumCulled={false}>
          {k !== 2 && <instancedBufferAttribute attach="instanceColor" args={[new Float32Array(cap * 3).fill(1), 3]} />}
        </instancedMesh>
      ))}
      <instancedMesh name="vehicle-lamps" ref={lampRef} args={[lamp.geo, lamp.mat, cap * 8]} frustumCulled={false}>
        <instancedBufferAttribute attach="instanceColor" args={[new Float32Array(cap * 8 * 3).fill(1), 3]} />
      </instancedMesh>
      <instancedMesh name="headlight-pools" ref={poolRef} args={[pool.geo, pool.mat, cap]} frustumCulled={false} renderOrder={1} />
    </group>
  );
}

type Mover = { kind: "depart" | "arrive"; stall: number; paint: number; segs: Seg[]; si: number; d: number; pause: number; speed: number; atKerb: boolean; /** lane s where a departing car joins traffic */ handoff?: number };

/** The +x street lane in front of the car park (hand-off to / take-over from traffic). */
function lotLane(sim: TrafficSim, laneZ: number, x: number) {
  return sim.pieces.find((p) => p.kind === "lane" && p.dir[0] === 1 && Math.abs(p.a[1] - laneZ) < 0.6 && p.a[0] <= x && p.b[0] >= x);
}

/**
 * HQ car park: parked SUVs plus the occasional car leaving (reverse out → aisle → driveway → waits for
 * a gap → joins traffic) or arriving (taken over from traffic on the near lane → parks nose-in).
 */
function ParkedCars({ plan, sim }: { plan: CityPlan; sim: TrafficSim }) {
  const lod = useVehicleLod();
  const suv = useVehicleMesh(vehicleUrl(0, lod));
  const ref = useRef<THREE.InstancedMesh>(null);
  const lot = useMemo(() => parkingLot(plan), [plan]);
  // mutable per-frame state lives in a ref (re-created when the plan changes)
  const stateRef = useRef<{ plan: CityPlan; stalls: { occupied: boolean; reserved: boolean; paint: number }[]; movers: Mover[]; next: number; rand: () => number } | null>(null);
  const cap = plan.parking.length + 4;
  useFrame((_, dtRaw) => {
    const mesh = ref.current;
    if (!mesh || !lot) return;
    const dt = Math.min(dtRaw, 0.25);
    if (stateRef.current?.plan !== plan) {
      stateRef.current = { plan, stalls: plan.parking.map((x) => ({ occupied: x.occupied, reserved: false, paint: Math.floor(x.tint * PAINT.length) % PAINT.length })), movers: [], next: sim.t + 25, rand: rng(plan.seed ^ 0x9a4c) };
    }
    const st = stateRef.current;
    // ── schedule a manoeuvre every 20–45 s of simulated time ──
    if (sim.t >= st.next) {
      st.next = sim.t + 5; // retry soon if nothing was possible
      const occupied = st.stalls.filter((x) => x.occupied).length / Math.max(1, st.stalls.length);
      const tryArrive = occupied < 0.85 && (occupied < 0.35 || st.rand() < 0.5);
      if (tryArrive) {
        const free = st.stalls.map((x, i) => i).filter((i) => !st.stalls[i]!.occupied && !st.stalls[i]!.reserved && canArrive(lot, plan.parking[i]!.x));
        const lane = lotLane(sim, lot.laneZ, lot.dwX - 10);
        const cand = lane && sim.vehicles.find((v: CityVehicle) => {
          if (v.kind !== 0 || v.piece !== lane.id) return false;
          const x = lane.a[0] + v.s;
          if (x < lot.dwX - 35 || x > lot.dwX - 8) return false;
          // nobody close behind (they would not see the slower turning car)
          return !sim.vehicles.some((o) => o !== v && o.piece === lane.id && o.s < v.s && v.s - o.s < 25);
        });
        if (free.length && lane && cand) {
          const i = free[Math.floor(st.rand() * free.length)]!;
          sim.vehicles.splice(sim.vehicles.indexOf(cand), 1);
          st.stalls[i]!.reserved = true;
          st.movers.push({ kind: "arrive", stall: i, paint: (cand.paint ?? cand.id) % PAINT.length, segs: arrivalPath(lot, lane.a[0] + cand.s, plan.parking[i]!.x), si: 0, d: 0, pause: 0, speed: Math.max(2.6, cand.speed), atKerb: false });
          st.next = sim.t + 20 + st.rand() * 25;
        }
      } else {
        const busy = st.movers.length > 1;
        const occ = st.stalls.map((x, i) => i).filter((i) => st.stalls[i]!.occupied && !st.stalls[i]!.reserved && canDepart(lot, plan.parking[i]!.x));
        if (!busy && occ.length) {
          const i = occ[Math.floor(st.rand() * occ.length)]!;
          st.stalls[i]!.occupied = false;
          st.movers.push({ kind: "depart", stall: i, paint: st.stalls[i]!.paint, segs: departurePath(lot, plan.parking[i]!.x), si: 0, d: 0, pause: 0.6, speed: 0, atKerb: false });
          st.next = sim.t + 20 + st.rand() * 25;
        }
      }
    }
    // ── advance movers ──
    let n = 0;
    const keep: Mover[] = [];
    for (const m of st.movers) {
      let done = false;
      if (m.pause > 0) m.pause -= dt;
      else if (m.atKerb) {
        const { seg, handoffX } = pullOutPath(lot);
        const lane = lotLane(sim, lot.laneZ, handoffX);
        const clear = lane && !sim.vehicles.some((o) => o.piece === lane.id && Math.abs(lane.a[0] + o.s - handoffX + 11) < 19);
        if (lane && clear) { m.segs = [seg]; m.si = 0; m.d = 0; m.atKerb = false; m.speed = 2; m.handoff = handoffX - lane.a[0]; }
      } else {
        const s = m.segs[m.si]!;
        const target = s.rev ? 1.3 : m.kind === "arrive" && m.si === 0 && m.segs.length > 5 ? Math.max(2.6, m.speed - 3 * dt) : 2.6;
        m.speed = m.speed < target ? Math.min(target, m.speed + 1.5 * dt) : target;
        m.d += m.speed * dt;
        if (m.d >= s.length) {
          m.si++;
          m.d = 0;
          const nx = m.segs[m.si];
          if (nx && nx.rev !== s.rev) { m.pause = 0.8; m.speed = 0; }
          if (!nx) {
            const handoff = m.handoff;
            if (m.kind === "arrive") { const x = st.stalls[m.stall]!; x.occupied = true; x.reserved = false; x.paint = m.paint; done = true; }
            else if (handoff != null) {
              const lane = lotLane(sim, lot.laneZ, lot.dwX + 5)!;
              const v = addVehicle(sim, lane.id, handoff, 0, m.paint);
              v.speed = 2;
              done = true;
            } else { m.atKerb = true; m.si = m.segs.length - 1; m.d = m.segs[m.si]!.length; }
          }
        }
      }
      if (done) continue;
      keep.push(m);
      const s = m.segs[Math.min(m.si, m.segs.length - 1)]!;
      const p = segPose(s, m.d, lot);
      m4.compose(v3.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), s3.set(1, 1, 1));
      mesh.setMatrixAt(n, m4);
      mesh.setColorAt(n++, c3.set(PAINT[m.paint]!));
    }
    st.movers = keep;
    plan.parking.forEach((stall, i) => {
      const x = st.stalls[i]!;
      if (!x.occupied || n >= cap) return;
      m4.compose(v3.set(stall.x, CURB_H + 0.15, stall.z), q.setFromAxisAngle(up, stall.yaw), s3.set(1, 1, 1));
      mesh.setMatrixAt(n, m4);
      mesh.setColorAt(n++, c3.set(PAINT[x.paint]!));
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.userData.parking = st; // diagnostics (QA scripts)
  });
  if (!suv || !plan.parking.length) return null;
  return (
    <instancedMesh name="car-park" key={String(lod)} ref={ref} args={[suv.geometry, suv.material, cap]} castShadow frustumCulled={false}>
      <instancedBufferAttribute attach="instanceColor" args={[new Float32Array(cap * 3).fill(1), 3]} />
    </instancedMesh>
  );
}

function Monorail({ plan }: { plan: CityPlan }) {
  const lod = useVehicleLod();
  const train = useVehicleMesh(vehicleUrl("monorail", lod));
  const ref = useRef<THREE.InstancedMesh>(null);
  const route = plan.monorail;
  const track = useMemo(() => {
    const g = new GeoBuilder();
    const { points } = route;
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!, b = points[(i + 1) % points.length]!;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-3) continue;
      g.box((a[0] + b[0]) / 2, MONORAIL_Y - 1, (a[1] + b[1]) / 2, 1.1, 0.9, len + 0.6, "#c9cdd2", Math.atan2(b[0] - a[0], b[1] - a[1]), "#9ea4ab");
    }
    // Pillars every ~22 m, kept out of junction boxes.
    const nearJ = (x: number, z: number) => plan.junctions.some((j) => Math.abs(j.x - x) < STOP_OFFSET + 1 && Math.abs(j.z - z) < STOP_OFFSET + 1);
    for (let d = 0; d < route.length; d += 22) {
      const p = routePose(route, d);
      if (nearJ(p.x, p.z)) continue;
      g.box(p.x, 0, p.z, 0.8, MONORAIL_Y - 1, 0.8, "#b7bcc2");
      g.box(p.x, MONORAIL_Y - 1.6, p.z, 1.6, 0.6, 1.6, "#b7bcc2");
    }
    return g.build();
  }, [route, plan]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), []);
  const dist = useRef(0);
  const CAR = 16.6, CARS = 2;
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    dist.current = (dist.current + Math.min(dt, 0.25) * 11) % route.length;
    let i = 0;
    for (const offset of [0, route.length / 2]) for (let k = 0; k < CARS; k++) {
      const d = dist.current + offset - k * CAR;
      const a = routePose(route, d + CAR / 2 - 1), b = routePose(route, d - CAR / 2 + 1), c = routePose(route, d);
      m4.compose(v3.set(c.x, MONORAIL_Y - 0.1, c.z), q.setFromAxisAngle(up, Math.atan2(a.x - b.x, a.z - b.z)), s3.set(1, 1, 1));
      mesh.setMatrixAt(i++, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  useEffect(() => () => { track.dispose(); mat.dispose(); }, [track, mat]);
  return (
    <group name="city-monorail">
      <mesh geometry={track} material={mat} receiveShadow />
      {train && <instancedMesh key={String(lod)} ref={ref} args={[train.geometry, train.material, 2 * CARS]} frustumCulled={false} />}
    </group>
  );
}

// ───────────────────────── pedestrians ─────────────────────────

type Walker = {
  loop: number; d: number; speed: number; lane: number; phase: number; color: string; seed: number;
  mode: "walk" | "approach" | "wait" | "cross";
  path: Point[]; pd: number; crossing: Crossing | null; next: { loop: number; d: number } | null; cooldown: number;
};

/** Position + heading along a polyline at distance `d` (clamped). */
function polyPose(path: Point[], d: number) {
  let rest = d;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]!, b = path[i + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (rest <= len || i === path.length - 2) {
      const t = len > 0 ? Math.min(1, rest / len) : 1;
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), done: rest >= len && i === path.length - 2 };
    }
    rest -= len;
  }
  const p = path[path.length - 1]!;
  return { x: p[0], z: p[1], yaw: 0, done: true };
}
const pathLength = (path: Point[]) => path.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1]) : 0), 0);

function Pedestrians({ plan, count, sim }: { plan: CityPlan; count: number; sim: TrafficSim }) {
  const body = useRef<THREE.InstancedMesh>(null), rest = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(() => {
    const shirt = new GeoBuilder();
    shirt.box(0, 0.82, 0, 0.42, 0.62, 0.24, "#ffffff");
    shirt.box(-0.27, 0.9, 0, 0.1, 0.5, 0.12, "#ffffff");
    shirt.box(0.27, 0.9, 0, 0.1, 0.5, 0.12, "#ffffff");
    const other = new GeoBuilder();
    other.box(-0.11, 0, 0, 0.15, 0.82, 0.18, "#2c3442");
    other.box(0.11, 0, 0, 0.15, 0.82, 0.18, "#2c3442");
    other.box(0, 1.46, 0, 0.26, 0.28, 0.26, "#e0b896", 0, "#3a2a22");
    other.box(0, 1.7, -0.02, 0.28, 0.08, 0.28, "#3a2a22");
    return { shirt: shirt.build(), other: other.build() };
  }, []);
  const mats = useMemo(() => ({ shirt: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, vertexColors: true }), other: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }) }), []);
  const { entries } = useMemo(() => buildCrossings(plan), [plan]);
  const walkers = useMemo<Walker[]>(() => {
    const loops = plan.walkLoops;
    if (!loops.length) return [];
    return Array.from({ length: count }, (_, i) => {
      const loop = i % loops.length;
      return {
        loop, d: (i * 37.7) % loops[loop]!.length, speed: 1.1 + ((i * 13) % 7) * 0.08, lane: ((i % 3) - 1) * 0.55, phase: i * 1.7, seed: (i * 2654435761) >>> 0,
        color: ["#c94f45", "#3d6fa8", "#e7c55a", "#4f9a7a", "#ede6da", "#7b5ea7", "#2f3a46", "#e58a4e"][i % 8]!,
        mode: "walk", path: [], pd: 0, crossing: null, next: null, cooldown: 0,
      };
    });
  }, [plan, count]);
  useLayoutEffect(() => {
    walkers.forEach((w, i) => body.current?.setColorAt(i, c3.set(w.color)));
    if (body.current?.instanceColor) body.current.instanceColor.needsUpdate = true;
  }, [walkers]);
  // leave no stale zebra occupancy behind on unmount / re-plan
  useEffect(() => () => { for (const w of walkers) if (w.mode === "cross" && w.crossing) sim.crosswalks.set(w.crossing.key, Math.max(0, (sim.crosswalks.get(w.crossing.key) ?? 1) - 1)); }, [walkers, sim]);
  useFrame((state, dtRaw) => {
    if (!body.current || !rest.current) return;
    const dt = Math.min(dtRaw, 0.25);
    const t = state.clock.elapsedTime;
    walkers.forEach((w, i) => {
      const loop: Route = plan.walkLoops[w.loop]!;
      let x: number, z: number, yaw: number, y = CURB_H, moving = true;
      if (w.mode === "walk") {
        const before = w.d;
        w.d = (w.d + w.speed * dt) % loop.length;
        w.cooldown = Math.max(0, w.cooldown - w.speed * dt);
        if (w.cooldown <= 0) {
          for (const e of entries[w.loop]!) {
            if (!passedOnLoop(before, w.d, e.d)) continue;
            w.seed = (Math.imul(w.seed ^ (w.seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
            if (w.seed % 100 < 45) {
              const kerb = e.crossing.ends[e.from], far = e.crossing.ends[1 - e.from]!;
              w.mode = "approach"; w.crossing = e.crossing; w.pd = 0;
              w.path = [e.fromPoint, kerb, far, e.toPoint];
              w.next = { loop: e.toLoop, d: e.toD };
            } else w.cooldown = 6;
            break;
          }
        }
        const p = routePose(loop, w.d);
        x = p.x; z = p.z; yaw = p.yaw;
      } else {
        const c = w.crossing!;
        const toKerb = Math.hypot(w.path[1]![0] - w.path[0]![0], w.path[1]![1] - w.path[0]![1]);
        if (w.mode === "approach") {
          w.pd = Math.min(toKerb, w.pd + w.speed * dt);
          if (w.pd >= toKerb) w.mode = "wait";
        } else if (w.mode === "wait") {
          moving = false;
          if (mayCross(sim, c, c.length / w.speed)) { w.mode = "cross"; sim.crosswalks.set(c.key, (sim.crosswalks.get(c.key) ?? 0) + 1); }
        } else {
          const before = w.pd;
          w.pd += w.speed * 1.1 * dt;
          if (before < toKerb + c.length && w.pd >= toKerb + c.length) sim.crosswalks.set(c.key, Math.max(0, (sim.crosswalks.get(c.key) ?? 1) - 1));
          if (w.pd >= pathLength(w.path)) {
            w.mode = "walk"; w.loop = w.next!.loop; w.d = w.next!.d; w.crossing = null; w.cooldown = 10;
          }
        }
        const p = w.mode === "walk" ? routePose(plan.walkLoops[w.loop]!, w.d) : polyPose(w.path, w.pd);
        x = p.x; z = p.z;
        yaw = w.mode === "wait" ? Math.atan2(w.path[2]![0] - w.path[1]![0], w.path[2]![1] - w.path[1]![1]) : p.yaw;
        if (w.mode === "cross" && onRoad(c, x, z)) y = 0;
      }
      const nx = Math.cos(yaw), nz = -Math.sin(yaw);
      const lane = w.mode === "walk" ? w.lane : w.lane * 0.5;
      const bob = moving ? Math.abs(Math.sin(t * 6 * w.speed + w.phase)) * 0.05 : 0;
      m4.compose(v3.set(x + nx * lane, y + bob, z + nz * lane), q.setFromAxisAngle(up, yaw), s3.set(1, 1, 1));
      body.current!.setMatrixAt(i, m4);
      rest.current!.setMatrixAt(i, m4);
    });
    body.current.instanceMatrix.needsUpdate = true;
    rest.current.instanceMatrix.needsUpdate = true;
  });
  useEffect(() => () => { geos.shirt.dispose(); geos.other.dispose(); mats.shirt.dispose(); mats.other.dispose(); }, [geos, mats]);
  if (!walkers.length) return null;
  return (
    <group name="city-pedestrians" userData={{ crosswalks: sim.crosswalks }}>
      <instancedMesh ref={body} args={[geos.shirt, mats.shirt, walkers.length]} frustumCulled={false} />
      <instancedMesh ref={rest} args={[geos.other, mats.other, walkers.length]} frustumCulled={false} />
    </group>
  );
}

// ───────────────────────── composition ─────────────────────────

export function City({ plan, hqW, hqD }: { plan: CityPlan; hqW: number; hqD: number }) {
  const graphics = useUI((s) => s.graphics);
  const clock = useRef(0);
  const vehicles = graphics === "low" ? 14 : graphics === "medium" ? 24 : 34;
  const walkers = graphics === "low" ? 24 : graphics === "medium" ? 48 : 80;
  // one simulation shared by traffic (steps it) and pedestrians (zebra crossings read lights/vehicles)
  const sim = useMemo(() => createTrafficSim(plan, vehicles), [plan, vehicles]);
  return (
    <group name="city">
      <Ground plan={plan} hqW={hqW} hqD={hqD} />
      <Buildings plan={plan} />
      <Props plan={plan} />
      <Trees plan={plan} />
      <Signals plan={plan} clock={clock} />
      <Pedestrians plan={plan} count={walkers} sim={sim} />
      <ModelBoundary label="vehicles">
        <Suspense fallback={null}>
          <Traffic sim={sim} count={vehicles} clock={clock} />
          <ParkedCars plan={plan} sim={sim} />
          <Monorail plan={plan} />
        </Suspense>
      </ModelBoundary>
    </group>
  );
}

export const ROAD_SURFACE_OFFSET = CURB_H + 0.15; // HQ plaza height above the asphalt
export { ROAD_W };
