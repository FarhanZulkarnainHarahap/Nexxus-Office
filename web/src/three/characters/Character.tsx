"use client";

/**
 * Production employee character: a cloned rig (shared geometry/textures) driven by skeletal clips,
 * a behaviour state machine and A* navigation.
 *
 *   target changes → (stand_up) → walk along path → align to seat/point → (sit_down) → activity loop
 *   press-and-hold / drag → lifted + struggle (spring follow) → release → land on nearest valid cell → recover
 *
 *   target.departing → walk to the elevator / entrance → onDeparted (the layer then removes the character)
 *   target.chat (shared break) → face the partner, alternate talking / listening
 *
 * What the character DOES is decided by the backend (real task state, or the server-side daily-life
 * simulation with `simulated: true`) or by explicit CEO directions (overrides). Dragging is purely
 * visual: it never pauses or cancels real AI execution, which runs server-side.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OverlayHtml } from "../systems/overlay";
import { CLIPS, getClip } from "./clips";
import { instantiate, setMorph, type Palette, type VrmTemplate } from "./vrm";
import { centerOf, findPath, nearestFree, type NavGrid, type Vec2 } from "../systems/navigation";
import { drag, DRAG, reactionLine } from "./interaction";
import type { Anchors, V3 } from "./anchors";
import { approach, findArm, rotateWorld, solveArm } from "./ik";
import { useCharacters } from "@/stores/characters";
import { useUI } from "@/stores/ui";
import type { Employee } from "@/types/api";
import { employeeStatusMeta } from "@/lib/status";
import { isStreaming, useAgentSignals } from "@/stores/agent-signals";
import { accelerate, bypassPoints, cellsAround, chatClip, detourOk, deskStretch, desiredWalkSpeed, giveWay, glanceTarget, inTheWay, nextFidget, speaking, strideRate, workWeights, type ChatRole } from "./behaviour";
import { livePositions, liveWalking } from "./presence";

export type CharacterTarget = {
  key: string;
  pos: Vec2;
  facing: number;
  seated: boolean;
  clip: string;
  label: string | null;
  simulated: boolean;
  /** CEO-directed position (override) rather than schedule/task-driven. */
  directed?: boolean;
  /** Furniture interaction anchors (hand IK targets, look targets…) and the interaction routine to run there. */
  anchors?: Anchors;
  routine?: "work" | "coffee";
  /** Server-side company command this destination belongs to (arrival is reported back). */
  commandId?: string;
  /** Where to appear when arriving on this floor by elevator (null = appear at target). */
  arriveFrom: Vec2 | null;
  /** Walking off this floor (to the elevator / out of the entrance); `onDeparted` fires on arrival. */
  departing?: boolean;
  /** Shared-break conversation partner (coffee / lounge). */
  chat?: ChatRole | null;
};

type Phase = "idle" | "standing" | "walking" | "sitting" | "settled" | "dragged" | "landing";
const WALK_SPEED = 1.25, RUN_SPEED = 2.6, FADE = 0.35;
const SEATED_CLIP = /sit|typing|mouse|reading|writing|meeting|eating|resting|monitor_read|thinking/;
const CHAT_CLIP = /^(talking|listening|meeting|resting)$/;
/** Standing clips that may be interrupted by a turn-on-the-spot (never recover/landing/sit transitions). */
const TURNABLE = /^(idle|waiting|talking|listening|drinking|turn_step|idle_\w+)$/;

export type BubbleActions = { chat: () => void; move: () => void; assign: () => void; more: (x: number, y: number) => void };

export function Character({ template, employee, palette, outfit = null, height, target, grid, others, outlines, selected, primary, onSelect, onCell, onDrop, onFocus, onArrive, onDeparted, actions }: {
  template: VrmTemplate;
  employee: Employee;
  palette: Palette;
  /** Today's outfit texture (outfits.ts), null = the model's own texture. */
  outfit?: THREE.Texture | null;
  height: number;
  target: CharacterTarget;
  grid: NavGrid | null;
  others: Set<number>;
  outlines: boolean;
  selected: boolean;
  /** Primary selection: shows the interaction bubble. */
  primary: boolean;
  /** additive = Ctrl/⌘ held (toggle multi-selection). */
  onSelect: (additive: boolean) => void;
  onCell: (id: string, cell: number, pos: Vec2) => void;
  /** Character released at a valid floor-local position. */
  onDrop: (id: string, pos: Vec2, facing: number) => void;
  onFocus: (pos: Vec2) => void;
  /** Reached a CEO-directed destination (advances the waypoint queue). */
  onArrive: (id: string) => void;
  /** Reached the exit point of a departure (target.departing). */
  onDeparted?: (id: string) => void;
  actions: BubbleActions;
}) {
  const { root, morphMeshes, constraints } = useMemo(() => instantiate(template, palette, { outlines, outfitMap: outfit }), [template, palette, outlines, outfit]);
  const group = useRef<THREE.Group>(null);
  const mixer = useMemo(() => new THREE.AnimationMixer(root), [root]);
  const action = useRef<THREE.AnimationAction | null>(null);
  // IK chains on this clone (names come from the template's humanoid map; works for VRM and Mixamo rigs)
  const rig = useMemo(() => {
    const n = (k: keyof VrmTemplate["bones"]) => template.bones[k]?.node;
    return {
      left: findArm(root, { upper: n("leftUpperArm"), lower: n("leftLowerArm"), hand: n("leftHand") }, 1),
      right: findArm(root, { upper: n("rightUpperArm"), lower: n("rightLowerArm"), hand: n("rightHand") }, -1),
      head: n("head") ? root.getObjectByName(n("head")!) ?? null : null,
    };
  }, [root, template]);
  const cup = useRef<THREE.Group>(null);
  const routine = useRef({ item: "" as string, ik: "none" as "both" | "mouse" | "rest" | "none", t: 0, until: 0, wL: 0, wR: 0, lastL: new THREE.Vector3(), lastR: new THREE.Vector3(), coffee: 0, stage: 0, hasCup: false, seed: hashSeed(employee.id), phase: (hashSeed(employee.id) % 997) / 97 });
  const st = useRef({
    phase: "idle" as Phase,
    pos: new THREE.Vector2(...(target.arriveFrom ?? target.pos)),
    vel: new THREE.Vector2(),
    lift: 0,
    yaw: target.facing,
    path: [] as Vec2[],
    targetKey: "",
    blink: 2,
    clipT: 0,
    /** Ground speed (m/s): accelerates from a stop, brakes into corners and arrivals. */
    speed: 0,
    /** Stepping round on the spot towards the target facing. */
    turning: false,
    /** Giving way: time spent slowed by someone ahead, cooldown after a long stand-off. */
    yieldT: 0,
    yieldCool: 0,
    /** Re-planned around the current blocker already; total re-plans (diagnostics). */
    replanned: false,
    replans: 0,
    /** Standing fidget in progress (clip id) and the countdown to the next one. */
    fidget: "",
    fidgetAt: 5 + (hashSeed(employee.id) % 7),
    fidgetN: 0,
  });
  const press = useRef<{ x: number; y: number; t: number; additive: boolean } | null>(null);
  const social = useRef({ t: 0, on: false, departed: "" });
  /** Social head look (chat partner / passing colleague): smoothed weight + last world target. */
  const gaze = useRef({ w: 0, target: new THREE.Vector3(), q: new THREE.Quaternion(), fwd: new THREE.Vector3(), head: new THREE.Vector3() });
  const headBusy = useRef(false);
  const outcome = useAgentSignals((s) => s.outcomes[employee.id]);
  const [hovered, setHovered] = useState(false);
  const [isDragged, setIsDragged] = useState(false);
  const overview = useUI((st) => st.overview);
  const [bubble, setBubble] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const scale = height / template.height;
  const setDragging = useCharacters((s) => s.setDragging);
  const openMenu = useCharacters((s) => s.openMenu);

  const play = (id: string, once = false) => {
    const clip = getClip(template, id);
    const next = mixer.clipAction(clip);
    if (action.current === next && !once) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.timeScale = 1;
    if (action.current) next.crossFadeFrom(action.current, FADE, false);
    next.play();
    action.current = next;
    st.current.clipT = 0;
  };

  const say = (moment: "pickup" | "release" | "move") => {
    const line = reactionLine(employee.id, employee.role.key, moment);
    if (!line) return;
    setBubble(line);
    window.setTimeout(() => setBubble((b) => (b === line ? null : b)), 2600);
  };

  // React to target changes (new activity / seat / floor arrival / CEO direction).
  useEffect(() => {
    const s = st.current;
    if (s.targetKey === target.key) return;
    const first = s.targetKey === "";
    s.targetKey = target.key;
    if (s.phase === "dragged" || s.phase === "landing") return; // re-evaluated after landing
    const dist = Math.hypot(target.pos[0] - s.pos.x, target.pos[1] - s.pos.y);
    if (first && !target.arriveFrom) {
      s.pos.set(target.pos[0], target.pos[1]);
      s.yaw = target.facing;
      s.phase = "settled";
      play(target.clip, false);
      if (target.commandId) onArrive(employee.id); // already standing at the destination
      return;
    }
    if (dist < 0.15) {
      s.phase = "settled";
      play(target.clip);
      if (!target.departing && (target.directed || target.commandId)) onArrive(employee.id);
      return;
    }
    social.current.departed = "";
    const wasSeated = s.phase === "settled" && action.current && SEATED_CLIP.test(action.current.getClip().name);
    s.path = (grid && findPath(grid, [s.pos.x, s.pos.y], target.pos, others)) ?? [[s.pos.x, s.pos.y], target.pos];
    if (target.directed && !first) say("move");
    if (wasSeated) {
      s.phase = "standing";
      play("stand_up", true);
    } else {
      s.phase = "walking";
      play(dist > 14 ? "run" : "walk");
    }
    setTick((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.key]);

  useEffect(() => () => {
    livePositions.delete(employee.id);
    liveWalking.delete(employee.id);
  }, [employee.id]);
  useEffect(() => () => {
    mixer.stopAllAction();
    action.current = null; // a remount (React StrictMode / fast refresh) restarts the clip in the frame loop
  }, [mixer]);

  // ── pointer interaction: click = select, hold/drag = pick up, double-click = focus, right-click = menu ──
  const toLocal = (e: ThreeEvent<PointerEvent>): Vec2 | null => {
    const parent = group.current?.parent;
    if (!parent) return null;
    const floorY = parent.getWorldPosition(new THREE.Vector3()).y;
    const hit = e.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY), new THREE.Vector3());
    if (!hit) return null;
    parent.worldToLocal(hit);
    return [hit.x, hit.z];
  };

  const beginDrag = () => {
    const s = st.current;
    if (drag.id) return;
    drag.id = employee.id;
    drag.point.copy(s.pos);
    s.phase = "dragged";
    s.vel.set(0, 0);
    s.path = [];
    setDragging(employee.id);
    setIsDragged(true);
    play("drag_struggle");
    say("pickup");
  };

  const endDrag = () => {
    const s = st.current;
    drag.id = null;
    drag.pointerId = -1;
    setDragging(null);
    setIsDragged(false);
    // land on the nearest walkable cell (never inside walls/furniture or outside the floor)
    const cell = grid && nearestFree(grid, s.pos.x, s.pos.y); // returns a grid cell (col, row)
    const land: Vec2 = grid && cell ? centerOf(grid, cell[0], cell[1]) : [s.pos.x, s.pos.y];
    s.pos.set(land[0], land[1]);
    s.vel.set(0, 0);
    s.phase = "landing";
    play("landing", true);
    say("release");
    onDrop(employee.id, [land[0], land[1]], s.yaw);
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    press.current = { x: e.clientX, y: e.clientY, t: performance.now(), additive: e.ctrlKey || e.metaKey };
    useCharacters.setState({ pressing: true });
    drag.pointerId = e.pointerId;
    (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current;
    if (p && !drag.id && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG.thresholdPx) beginDrag();
    if (drag.id === employee.id) {
      const pt = toLocal(e);
      if (pt) drag.point.set(pt[0], pt[1]);
    }
  };
  const finishPress = (e: ThreeEvent<PointerEvent>, cancelled: boolean) => {
    const p = press.current;
    press.current = null;
    useCharacters.setState({ pressing: false });
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    if (drag.id === employee.id) endDrag();
    else if (p && !cancelled) onSelect(p.additive);
  };

  /** Furniture interaction routine + IK (runs after the mixer every frame). */
  const _w = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), fwd: new THREE.Vector3(), head: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  const runRoutine = (dt: number) => {
    const r = routine.current;
    const s = st.current;
    const parent = group.current?.parent;
    const A = target.anchors;
    const active = Boolean(parent && A && target.routine && s.phase === "settled" && !isDragged);
    const toWorld = (v: V3, out: THREE.Vector3) => parent!.localToWorld(out.set(v[0], v[1], v[2]));
    let tL: THREE.Vector3 | null = null, tR: THREE.Vector3 | null = null, look: V3 | null = null;
    _w.fwd.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    if (active && A!.kind === "work") {
      r.t += dt;
      if (!r.item || r.t >= r.until) {
        const real = employee.state?.status === "WORKING";
        // real agent signals pick the micro-activity: streaming → typing, processing → monitor, failed → thinking
        const w: Record<string, number> = workWeights({ real, clip: target.clip, streaming: isStreaming(employee.id), failed: outcome?.kind === "failed" });
        r.seed = (r.seed * 1664525 + 1013904223) >>> 0;
        let pick = (r.seed / 4294967296) * Object.values(w).reduce((x, y) => x + y, 0);
        let item = "typing";
        for (const [k, v] of Object.entries(w)) if ((pick -= v) <= 0) { item = k; break; }
        if (item === r.item && item !== "typing") item = "typing"; // avoid repeating short items back-to-back
        if (r.item !== "sit_stretch" && deskStretch(isStreaming(employee.id), ((r.seed >>> 5) % 1000) / 1000)) item = "sit_stretch";
        const span: Record<string, [number, number]> = { typing: [15, 40], mouse: [5, 12], monitor_read: [6, 15], thinking: [4, 8], sit_stretch: [3.3, 3.3] };
        const [lo, hi] = span[item]!;
        r.item = item;
        r.t = 0;
        r.until = lo + ((r.seed >>> 8) / 16777216) * (hi - lo);
        r.ik = item === "typing" ? "both" : item === "mouse" ? "mouse" : item === "monitor_read" ? "rest" : "none";
        play(item);
      }
      const W = A as Extract<Anchors, { kind: "work" }>;
      const tt = performance.now() / 1000 + r.phase;
      if (r.ik === "both") {
        tL = toWorld(W.leftHand, _w.a).add(new THREE.Vector3(0, 0.007 * Math.max(0, Math.sin(tt * 17)), 0));
        tR = toWorld(W.rightHand, _w.b).add(new THREE.Vector3(0, 0.007 * Math.max(0, Math.sin(tt * 15 + 1.7)), 0));
      } else if (r.ik === "mouse") {
        tL = toWorld(W.leftHand, _w.a);
        tR = toWorld(W.mouse, _w.b).add(new THREE.Vector3(0.012 * Math.sin(tt * 1.3), 0, 0.012 * Math.cos(tt * 0.9)));
      } else if (r.ik === "rest") {
        tL = toWorld(W.leftHand, _w.a).addScaledVector(_w.fwd, -0.05);
        tR = toWorld(W.rightHand, _w.b).addScaledVector(_w.fwd, -0.05);
      }
      look = r.item === "sit_stretch" ? null : W.look;
    } else if (active && A!.kind === "counter") {
      // coffee: press → wait → take cup → drink cycle. Stages advance only once the hand has reached its target.
      const C = A as Extract<Anchors, { kind: "counter" }>;
      r.coffee += dt;
      rig.head?.getWorldPosition(_w.head);
      const mouth = _w.b.copy(_w.head).addScaledVector(_w.fwd, 0.11).add(new THREE.Vector3(0, 0.03, 0));
      const chest = new THREE.Vector3().copy(_w.head).addScaledVector(_w.fwd, 0.26).add(new THREE.Vector3(0, -0.36, 0));
      if (r.stage === 0) {
        tR = toWorld(C.button, _w.a);
        if (r.coffee > 1.4 && r.wR > 0.9) {
          r.stage = 1;
          r.coffee = 0;
        }
      } else if (r.stage === 1) {
        if (r.coffee > 2.4) {
          r.stage = 2;
          r.coffee = 0;
        }
      } else if (r.stage === 2) {
        tR = toWorld(C.cupRest, _w.a).add(new THREE.Vector3(0, 0.05, 0));
        if (r.coffee > 0.8 && r.wR > 0.9) {
          r.stage = 3;
          r.coffee = 0;
          r.hasCup = true;
        }
      } else {
        const cyc = r.coffee % 7;
        tR = cyc >= 1.4 && cyc < 2.8 ? mouth.clone() : chest;
      }
      look = r.stage < 3 ? C.look : null;
    } else if (r.item || r.stage || r.hasCup) {
      // left the interaction: reset the routine (cup put down, weights blend out below)
      r.item = "";
      r.stage = 0;
      r.coffee = 0;
      r.hasCup = false;
    }
    r.wL = approach(r.wL, tL ? 1 : 0, dt, 5);
    r.wR = approach(r.wR, tR ? 1 : 0, dt, 5);
    if (tL) r.lastL.copy(tL);
    if (tR) r.lastR.copy(tR);
    if (rig.left && r.wL > 0.01) solveArm(rig.left, r.lastL, r.wL, _w.fwd);
    if (rig.right && r.wR > 0.01) solveArm(rig.right, r.lastR, r.wR, _w.fwd);
    // head looks towards the monitor / machine (max ~35°)
    headBusy.current = Boolean(rig.head && look && parent);
    if (rig.head && look && parent) {
      rig.head.getWorldPosition(_w.head);
      const dir = toWorld(look, _w.a).sub(_w.head).normalize();
      _w.q.setFromUnitVectors(_w.fwd, dir);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(_w.q.w)));
      if (ang > 0.61) _w.q.slerp(new THREE.Quaternion(), 1 - 0.61 / ang);
      rotateWorld(rig.head, new THREE.Quaternion().slerp(_w.q, 0.6));
    }
    // cup prop follows the right hand in world space and stays upright
    const c = cup.current;
    if (c && group.current) {
      c.visible = r.hasCup || (r.stage === 2 && active);
      if (c.visible) {
        if (r.hasCup && rig.right) group.current.worldToLocal(rig.right.hand.getWorldPosition(_w.a).add(new THREE.Vector3(0, -0.03, 0)));
        else if (A?.kind === "counter") group.current.worldToLocal(toWorld((A as Extract<Anchors, { kind: "counter" }>).cupRest, _w.a));
        c.position.copy(_w.a);
      }
    }
  };

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const s = st.current;
    // hold-to-pick-up without moving
    if (press.current && !drag.id && performance.now() - press.current.t > DRAG.holdMs) beginDrag();

    // nothing playing (mixer stopped by an effect cleanup): resume the clip that belongs to the current phase
    if (!action.current) play(s.phase === "walking" ? "walk" : s.phase === "dragged" ? "drag_struggle" : routine.current.item || target.clip);
    mixer.update(dt);
    if (constraints) {
      root.updateMatrixWorld(true);
      constraints.update();
    }
    s.clipT += dt;
    runRoutine(dt);
    s.blink -= dt;
    setMorph(morphMeshes, "Fcl_EYE_Close", s.blink < 0.12 ? 1 : 0);
    if (s.blink < 0) s.blink = 2 + Math.random() * 3;
    const talking = action.current && /talking|meeting/.test(action.current.getClip().name);
    setMorph(morphMeshes, "Fcl_MTH_A", talking ? 0.35 * Math.max(0, Math.sin(s.clipT * 11)) : 0);

    if (s.phase === "dragged") {
      // spring follow towards the pointer, clamped to the floor grid bounds
      let tx = drag.point.x, tz = drag.point.y;
      if (grid) {
        tx = THREE.MathUtils.clamp(tx, grid.x0 + 0.3, grid.x0 + grid.cols * 0.2 - 0.3);
        tz = THREE.MathUtils.clamp(tz, grid.z0 + 0.3, grid.z0 + grid.rows * 0.2 - 0.3);
      }
      s.vel.x += (tx - s.pos.x) * DRAG.stiffness * dt;
      s.vel.y += (tz - s.pos.y) * DRAG.stiffness * dt;
      s.vel.multiplyScalar(Math.exp(-DRAG.damping * dt));
      s.pos.addScaledVector(s.vel, dt);
      s.lift += (DRAG.lift - s.lift) * (1 - Math.exp(-10 * dt));
      const speed = s.vel.length();
      if (action.current) action.current.timeScale = 1 + Math.min(speed, 4) * 0.35; // struggle harder when moved fast
      if (speed > 0.3) s.yaw = lerpAngle(s.yaw, Math.atan2(s.vel.x, s.vel.y), 1 - Math.exp(-4 * dt));
    } else {
      s.lift += (0 - s.lift) * (1 - Math.exp(-14 * dt));
    }

    if (s.phase === "landing" && s.clipT > 0.85) {
      s.phase = "settled";
      play("recover", true);
    }
    if (s.phase === "settled" && action.current?.getClip().name === "recover" && s.clipT > 1.5) {
      // walk to (or stay at) the current target
      const dist = Math.hypot(target.pos[0] - s.pos.x, target.pos[1] - s.pos.y);
      if (dist < 0.15) play(target.clip);
      else {
        s.path = (grid && findPath(grid, [s.pos.x, s.pos.y], target.pos, others)) ?? [[s.pos.x, s.pos.y], target.pos];
        s.phase = "walking";
        play("walk");
      }
      s.targetKey = target.key;
    }

    if (s.phase === "standing" && s.clipT > 0.85) {
      s.phase = "walking";
      play("walk");
    }
    // shared-break conversation: once settled (and holding a cup at the coffee point), take turns talking
    const so = social.current;
    let chatYaw: number | null = null;
    const chat = target.chat;
    if (chat && s.phase === "settled" && !isDragged && !target.departing && (target.seated || target.routine !== "coffee" || routine.current.stage === 3)) {
      so.t += dt;
      so.on = true;
      const clip = chatClip(target.seated, speaking(so.t, chat.first, routine.current.phase));
      if (action.current?.getClip().name !== clip && !s.turning) play(clip);
      if (!target.seated) chatYaw = Math.atan2(chat.with[0] - s.pos.x, chat.with[1] - s.pos.y);
    } else if (so.on) {
      so.on = false;
      so.t = 0;
      if (s.phase === "settled" && action.current && CHAT_CLIP.test(action.current.getClip().name) && action.current.getClip().name !== target.clip) play(target.clip);
    }
    // departure finished: hand back to the layer (it removes the character from this floor)
    if (target.departing && s.phase === "settled" && s.clipT > 0.4 && so.departed !== target.key) {
      so.departed = target.key;
      onDeparted?.(employee.id);
    }
    if (s.phase === "walking") {
      const next = s.path[1];
      if (!next) {
        s.phase = target.seated ? "sitting" : "settled";
        s.pos.set(target.pos[0], target.pos[1]);
        if (target.departing) play("idle");
        else if (target.seated) play("sit_down", true);
        else play(target.clip);
        if (!target.departing && (target.directed || target.commandId)) onArrive(employee.id);
        s.speed = 0;
      } else {
        const dx = next[0] - s.pos.x, dz = next[1] - s.pos.y;
        const d = Math.hypot(dx, dz);
        const base = action.current?.getClip().name === "run" ? RUN_SPEED : WALK_SPEED;
        let remaining = d;
        for (let i = 1; i + 1 < s.path.length; i++) remaining += Math.hypot(s.path[i + 1]![0] - s.path[i]![0], s.path[i + 1]![1] - s.path[i]![1]);
        let want = desiredWalkSpeed(base, remaining, d > 1e-6 ? (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / d : 1);
        // give way to whoever is right ahead: slow down (the higher id) and step aside (both)
        if (s.yieldCool > 0) s.yieldCool -= dt;
        const blocker = s.yieldCool > 0 ? null : inTheWay(employee.id, s.pos, s.yaw, livePositions);
        if (blocker) {
          const gw = giveWay(employee.id, blocker, liveWalking.has(blocker.id));
          want *= gw.speed;
          s.yieldT += dt;
          // blocked for a while: re-plan around whoever is in the way (once per stand-off), else walk on after 2.5 s
          const bp = s.yieldT > 1.2 && grid && !s.replanned ? livePositions.get(blocker.id) : undefined;
          if (bp && grid) {
            s.replanned = true;
            const avoid = new Set(others);
            for (const c of cellsAround(grid, bp.x, bp.y, 0.25)) avoid.add(c);
            const detour = findPath(grid, [s.pos.x, s.pos.y], target.pos, avoid);
            let len = Infinity;
            if (detour && detour.length > 1) {
              len = 0;
              for (let i = 0; i + 1 < detour.length; i++) len += Math.hypot(detour[i + 1]![0] - detour[i]![0], detour[i + 1]![1] - detour[i]![1]);
            }
            if (detour && detourOk(len, remaining)) {
              s.path = detour;
              s.replans++;
              s.yieldT = 0;
              s.yieldCool = 1.5;
            } else {
              // no grid detour (narrow corridor): squeeze past beside them, then rejoin the route
              const pass = bypassPoints(bp, s.yaw, s.pos).find((pts) => pts.every(([x, z]) => walkable(grid, x, z)));
              if (pass) {
                s.path = [[s.pos.x, s.pos.y], ...pass, ...s.path.slice(1)];
                s.replans++;
                s.yieldT = 0;
                s.yieldCool = 2.5;
              }
            }
          }
          if (s.yieldT > 2.5) {
            s.yieldT = 0;
            s.yieldCool = 1.5; // long stand-off (someone standing still in a corridor): just walk on
          }
          const nx = s.pos.x + Math.cos(s.yaw) * gw.side * 0.35 * dt, nz = s.pos.y - Math.sin(s.yaw) * gw.side * 0.35 * dt;
          if (!grid || walkable(grid, nx, nz)) s.pos.set(nx, nz);
        } else {
          s.yieldT = 0;
          s.replanned = false;
        }
        s.speed = accelerate(s.speed, want, dt);
        // stopped to give way: stand (no treading on the spot), resume the stride when moving again
        const moving = s.speed > 0.06 || want > 0.06;
        const cur = action.current?.getClip().name ?? "";
        if (!moving && cur !== "idle") play("idle");
        else if (moving && cur === "idle") play("walk");
        if (action.current && /^(walk|run)$/.test(action.current.getClip().name)) action.current.timeScale = strideRate(s.speed, base);
        const step = s.speed * dt;
        if (d <= step) {
          s.pos.set(next[0], next[1]);
          s.path.shift();
        } else s.pos.set(s.pos.x + (dx / d) * step, s.pos.y + (dz / d) * step);
        s.yaw = lerpAngle(s.yaw, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
      }
    } else if (s.phase !== "dragged") {
      // large turns while standing are stepped round on the spot instead of sliding the feet
      const want = chatYaw ?? target.facing;
      const diff = Math.abs(Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)));
      const name = action.current?.getClip().name ?? "";
      const canStep = s.phase === "settled" && !target.seated && !isDragged && TURNABLE.test(name);
      if (canStep && !s.turning && diff > 0.7) {
        s.turning = true;
        s.fidget = "";
        play("turn_step");
      }
      if (s.turning) {
        s.yaw = lerpAngle(s.yaw, want, 1 - Math.exp(-4.5 * dt));
        if (diff < 0.08 || !canStep) {
          s.turning = false;
          if (canStep) play(routine.current.item || target.clip);
        }
      } else s.yaw = lerpAngle(s.yaw, want, 1 - Math.exp(-8 * dt));
    }
    // standing fidgets (weight shift, look around, check the watch, stretch) while idling or waiting without a routine
    if (s.phase === "settled" && !target.seated && !target.routine && !target.chat && !target.departing && !s.turning && !isDragged && /^(idle|waiting)$/.test(target.clip)) {
      if (s.fidget) {
        if (s.clipT > CLIPS[s.fidget]!.duration - 0.3) {
          s.fidget = "";
          play(target.clip);
        }
      } else if ((s.fidgetAt -= dt) <= 0 && action.current?.getClip().name === target.clip) {
        const f = nextFidget(routine.current.seed, s.fidgetN++);
        s.fidget = f.clip;
        s.fidgetAt = f.wait;
        play(f.clip, true);
      }
    } else if (s.fidget) s.fidget = "";
    if (s.phase === "sitting" && s.clipT > 0.85) {
      s.phase = "settled";
      play(target.clip);
    }
    // position is reported every frame (cheap map writes): path previews and click-to-move need it even for seated characters
    if (grid) {
      onCell(employee.id, Math.floor((s.pos.y - grid.z0) / 0.2) * grid.cols + Math.floor((s.pos.x - grid.x0) / 0.2), [s.pos.x, s.pos.y]);
    }
    // social head look: chat partner, else an occasional glance at a colleague just ahead (never fights the routine's look)
    {
      const gz = gaze.current;
      const parent = group.current?.parent;
      let want: [number, number, number] | null = null;
      if (!headBusy.current && parent && !isDragged && rig.head) {
        const chatWith = target.chat && s.phase === "settled" ? target.chat.with : null;
        if (chatWith) want = [chatWith[0], target.seated ? 1.2 : 1.5, chatWith[1]];
        else if (s.phase === "walking" || (s.phase === "settled" && !target.seated && !target.routine)) {
          const cycle = (performance.now() / 1000 + routine.current.phase * 3) % 6;
          if (cycle < 1.8) {
            const p = glanceTarget(employee.id, s.pos, s.yaw, livePositions);
            if (p) want = [p.x, 1.5, p.y];
          }
        }
      }
      if (want && parent) parent.localToWorld(gz.target.set(want[0], want[1], want[2]));
      gz.w = approach(gz.w, want ? 1 : 0, dt, 4);
      if (gz.w > 0.01 && rig.head && !headBusy.current) {
        rig.head.getWorldPosition(gz.head);
        gz.fwd.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
        const dir = gz.target.clone().sub(gz.head).normalize();
        gz.q.setFromUnitVectors(gz.fwd, dir);
        const ang = 2 * Math.acos(Math.min(1, Math.abs(gz.q.w)));
        if (ang > 0.61) gz.q.slerp(new THREE.Quaternion(), 1 - 0.61 / ang);
        rotateWorld(rig.head, new THREE.Quaternion().slerp(gz.q, 0.6 * gz.w));
      }
    }
    livePositions.set(employee.id, s.pos);
    if (s.phase === "walking" && s.speed > 0.1) liveWalking.add(employee.id);
    else liveWalking.delete(employee.id);
    const g = group.current;
    if (g) {
      g.position.set(s.pos.x, s.lift, s.pos.y);
      g.rotation.y = s.yaw;
      // diagnostics for headless QA (same pattern as door-leaf / car-park userData)
      g.userData.motion = s;
      g.userData.clip = action.current?.getClip().name ?? "";
    }
  });

  const status = employee.state?.status ?? "OFFLINE";
  const meta = employeeStatusMeta[status];
  const working = status === "WORKING";
  const showLabel = working || selected || hovered || status === "WAITING_APPROVAL" || status === "WAITING_INPUT" || (target.simulated && target.label) || target.directed || Boolean(outcome) || target.departing;

  return (
    <group
      ref={group}
      userData={{ nexxusCharacter: true, employeeId: employee.id, employeeName: employee.name }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finishPress(e, false)}
      onPointerCancel={(e) => finishPress(e, true)}
      onLostPointerCapture={(e) => {
        // focus loss / interrupted touch: never leave a character floating mid-air
        if (press.current || drag.id === employee.id) finishPress(e, true);
      }}
      // selection happens on pointer-up; swallow the click so the floor plane below doesn't clear it
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onFocus([st.current.pos.x, st.current.pos.y]);
      }}
      onContextMenu={(e) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        openMenu({ employeeId: employee.id, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "grab";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
    >
      <primitive object={root} scale={scale} position={[0, -template.footY * scale, 0]} />
      {/* coffee cup prop (shown during the coffee routine, attached to the right hand) */}
      <group ref={cup} visible={false}>
        <mesh position={[0, 0.045, 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.032, 0.09, 20]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.088, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.034, 20]} />
          <meshStandardMaterial color="#5a3a24" roughness={0.3} />
        </mesh>
      </group>
      {/* simplified interaction collider: raycasts hit this capsule-sized box, not the detailed skinned mesh */}
      <mesh position={[0, height / 2, 0]} visible={false}>
        <boxGeometry args={[0.6, height, 0.5]} />
      </mesh>
      {/* subtle error indication: a faint red ring after a real task failure */}
      {outcome?.kind === "failed" && !selected && !hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[0.36, 0.42, 40]} />
          <meshBasicMaterial color="#EF4444" transparent opacity={0.45} toneMapped={false} />
        </mesh>
      )}
      {(selected || hovered) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.38, 0.44, 40]} />
          <meshBasicMaterial color="#a78bfa" transparent opacity={selected ? 0.9 : 0.45} toneMapped={false} />
        </mesh>
      )}
      {primary && !isDragged && !overview && (
        <OverlayHtml position={[0, height + 0.35, 0]} center zIndexRange={[40, 0]}>
          <InteractionBubble employee={employee} activity={target.label ?? meta.label} simulated={target.simulated} directed={Boolean(target.directed)} line={bubble} actions={actions} />
        </OverlayHtml>
      )}
      {bubble && !primary && !overview && (
        <OverlayHtml position={[0, height + 0.55, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
          <div className="max-w-[220px] rounded-2xl border border-white/10 bg-[#f5f3ff] px-2.5 py-1 text-[11px] font-medium text-[#151225] shadow-lg">{bubble}</div>
        </OverlayHtml>
      )}
      {showLabel && !bubble && !primary && !overview && (
        <OverlayHtml position={[0, height + 0.25, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <div
            className="flex max-w-[220px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-lg backdrop-blur-md"
            style={{ borderColor: `${employee.accentColor}66`, background: "rgba(21,18,37,0.84)", color: "#f5f3ff" }}
          >
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: outcome?.kind === "failed" ? "#EF4444" : meta.tone === "warning" ? "#F59E0B" : working ? "#A78BFA" : target.simulated ? "#64748b" : "#22C55E" }} />
            <span className="truncate">{hovered && !selected ? `${employee.name} · ${employee.role.title}` : selected && !working && !target.label ? employee.name : (employee.currentTask?.title ?? target.label ?? meta.label)}</span>
            {/* real work keeps running server-side while the character is moved around */}
            {working && (isDragged || target.directed) && <span className="rounded bg-primary/30 px-1 text-[8.5px] tracking-wide text-[#e9e3ff] uppercase">working in background</span>}
            {target.simulated && !working && !target.directed && <span className="rounded bg-white/10 px-1 text-[8.5px] tracking-wide text-[#a7a1b8] uppercase">sim</span>}
            {outcome?.kind === "failed" && !working && <span title={outcome.detail} className="rounded bg-[#EF4444]/25 px-1 text-[8.5px] tracking-wide text-[#fecaca] uppercase">task failed</span>}
            {outcome?.kind === "done" && !working && <span className="rounded bg-[#22C55E]/25 px-1 text-[8.5px] tracking-wide text-[#bbf7d0] uppercase">✓ done</span>}
          </div>
        </OverlayHtml>
      )}
    </group>
  );
}

/** Compact world-space bubble for the primary selected character (v3 §16–17). */
function InteractionBubble({ employee, activity, simulated, directed, line, actions }: { employee: Employee; activity: string; simulated: boolean; directed: boolean; line: string | null; actions: BubbleActions }) {
  const status = employee.state?.status ?? "OFFLINE";
  const meta = employeeStatusMeta[status];
  const task = employee.currentTask?.title;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div onPointerDown={stop} onContextMenu={stop} className="relative w-[248px] rounded-2xl border border-primary/50 bg-[#151225]/95 p-2.5 text-[#f5f3ff] shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl">
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static portrait */}
        <img src={employee.avatarUrl ?? "/avatars/silhouette.svg"} alt="" width={34} height={34} className="size-[34px] rounded-full bg-[#2b2342] object-cover" />
        <div className="min-w-0">
          <div className="truncate text-[12.5px] leading-tight font-semibold">{employee.name}</div>
          <div className="truncate text-[10.5px] text-[#a7a1b8]">{employee.role.title}</div>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: status === "WORKING" ? "#A78BFA" : meta.tone === "warning" ? "#F59E0B" : "#22C55E" }} />
        <span className="truncate">{task ? `Working on ${task}` : meta.label}</span>
      </div>
      <div className="mt-0.5 truncate text-[10.5px] text-[#a7a1b8]">
        {activity}
        {simulated && !directed ? " · simulated" : ""}
      </div>
      {line && <div className="mt-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] italic">“{line}”</div>}
      <div className="mt-2 grid grid-cols-4 gap-1">
        <button onClick={actions.chat} className="col-span-2 rounded-lg bg-white/10 px-1.5 py-1 text-[11px] font-medium hover:bg-white/15">Private Chat</button>
        <button onClick={actions.move} title="Move (M)" className="col-span-2 rounded-lg bg-[#8b5cf6] px-1.5 py-1 text-[11px] font-semibold hover:bg-[#7c4dea]">Move (M)</button>
        <button onClick={actions.assign} className="col-span-2 rounded-lg bg-white/10 px-1.5 py-1 text-[11px] hover:bg-white/15">Assign Task</button>
        <button onClick={(e) => actions.more(e.clientX, e.clientY)} className="col-span-2 rounded-lg bg-white/10 px-1.5 py-1 text-[11px] hover:bg-white/15">More…</button>
      </div>
      <div className="absolute -bottom-[7px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-r border-b border-primary/50 bg-[#151225]" />
    </div>
  );
}

function hashSeed(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Nav-grid cell at a floor-local point is free (inside the grid, not blocked by walls/furniture). */
function walkable(g: NavGrid, x: number, z: number) {
  const c = Math.floor((x - g.x0) / 0.2), r = Math.floor((z - g.z0) / 0.2);
  return c >= 0 && r >= 0 && c < g.cols && r < g.rows && !g.blocked[r * g.cols + c];
}

function lerpAngle(a: number, b: number, t: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
