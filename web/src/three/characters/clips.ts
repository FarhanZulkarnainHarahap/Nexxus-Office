/**
 * Skeletal animation clips for VRM humanoids (keyframed, original work).
 *
 * Poses are authored as world-aligned humanoid deltas in degrees (Euler XYZ, model faces +Z,
 * character's left = +X), the same convention as three-vrm's normalized humanoid. They are
 * converted per model template to local bone quaternions:
 *     local = inv(parentWorldRest) · Δ · parentWorldRest · localRest
 * which retargets the same clip onto any VRM 1.0 rig (VRoid exports, the pixiv sample, …).
 *
 * Conventions: +X pitch = lean/bend forward (spine, head) · upperLeg −X = thigh forward ·
 * lowerLeg +X = knee bend · left arm down = Z −, right arm down = Z + · arm forward = X − ·
 * left elbow bend = Y −, right elbow bend = Y +.
 */
import * as THREE from "three";
import type { VRMHumanBoneName } from "@pixiv/three-vrm";
import type { VrmTemplate } from "./vrm";

type E = [number, number, number];
type Pose = Partial<Record<VRMHumanBoneName, E>> & { _hips?: E };
type Key = [number, Pose];
export type ClipDef = { duration: number; loop: boolean; keys: Key[] };

const ARMS_DOWN: Pose = {
  leftUpperArm: [0, 0, -72], rightUpperArm: [0, 0, 72],
  leftLowerArm: [0, -12, 0], rightLowerArm: [0, 12, 0],
  leftHand: [0, 0, -6], rightHand: [0, 0, 6],
};
const RELAXED_FINGERS: Pose = curl(12);
function curl(deg: number, side: "both" | "left" | "right" = "both"): Pose {
  const out: Pose = {};
  const fingers = ["Index", "Middle", "Ring", "Little"] as const;
  for (const s of side === "both" ? ["left", "right"] : [side]) {
    const sign = s === "left" ? -1 : 1;
    for (const f of fingers) for (const seg of ["Proximal", "Intermediate", "Distal"]) out[`${s}${f}${seg}` as VRMHumanBoneName] = [0, 0, sign * deg];
    out[`${s}ThumbProximal` as VRMHumanBoneName] = [0, sign * -deg * 0.6, 0];
  }
  return out;
}

const STAND: Pose = { ...ARMS_DOWN, ...RELAXED_FINGERS, spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], leftUpperLeg: [0, 0, 0], rightUpperLeg: [0, 0, 0], leftLowerLeg: [0, 0, 0], rightLowerLeg: [0, 0, 0], leftFoot: [0, 0, 0], rightFoot: [0, 0, 0], _hips: [0, 0, 0] };
/** Seated: hips lowered to a 0.48 m seat (scaled per model in build), thighs horizontal, shins down. */
const SIT: Pose = { ...STAND, leftUpperLeg: [-88, 0, 4], rightUpperLeg: [-88, 0, -4], leftLowerLeg: [86, 0, 0], rightLowerLeg: [86, 0, 0], leftFoot: [4, 0, 0], rightFoot: [4, 0, 0], spine: [4, 0, 0], _hips: [0, -0.28, -0.04] };
const at = (base: Pose, over: Pose): Pose => ({ ...base, ...over });
/** Typing posture: elbows ~90°, forearms forward, wrists flat. */
const TYPE: Pose = at(SIT, { spine: [8, 0, 0], chest: [4, 0, 0], head: [10, 0, 0], leftUpperArm: [-28, 0, -78], rightUpperArm: [-28, 0, 78], leftLowerArm: [0, -78, 0], rightLowerArm: [0, 78, 0], leftHand: [0, 0, -4], rightHand: [0, 0, 4], ...curl(22) });

function cycle(duration: number, steps: number, fn: (phase: number) => Pose): ClipDef {
  const keys: Key[] = [];
  for (let i = 0; i <= steps; i++) keys.push([(duration * i) / steps, fn((i / steps) * Math.PI * 2)]);
  return { duration, loop: true, keys };
}
const S = Math.sin, C = Math.cos;

function walk(speed: number, stride: number, knee: number, lean: number, arm: number, bob: number): (p: number) => Pose {
  return (p) => at(STAND, {
    leftUpperLeg: [-stride * S(p), 0, 0], rightUpperLeg: [stride * S(p), 0, 0],
    leftLowerLeg: [knee * Math.max(0, S(p + 1.6)) + 6, 0, 0], rightLowerLeg: [knee * Math.max(0, S(p + 1.6 + Math.PI)) + 6, 0, 0],
    leftFoot: [6 * S(p - 0.6), 0, 0], rightFoot: [-6 * S(p - 0.6), 0, 0],
    leftUpperArm: [arm * S(p), 0, -74], rightUpperArm: [-arm * S(p), 0, 74],
    leftLowerArm: [0, -18 - 8 * Math.max(0, S(p)), 0], rightLowerArm: [0, 18 + 8 * Math.max(0, -S(p)), 0],
    spine: [lean, 4 * S(p), 0], chest: [lean * 0.5, -6 * S(p), 0], head: [-lean * 0.4, 0, 0],
    _hips: [0, -bob * Math.abs(C(p)) * speed, 0],
  });
}

export const CLIPS: Record<string, ClipDef> = {
  idle: cycle(4, 8, (p) => at(STAND, { chest: [1.5 * S(p), 0, 0], head: [2 * S(p + 1), 3 * S(p * 0.5), 0], spine: [0, 0, 1 * S(p)] })),
  walk: cycle(1.05, 16, walk(1, 26, 38, 3, 18, 0.025)),
  run: cycle(0.66, 16, walk(1.4, 42, 80, 12, 40, 0.05)),
  stairs_up: cycle(1.15, 16, walk(1, 34, 70, 9, 16, 0.02)),
  stairs_down: cycle(1.15, 16, walk(1, 22, 30, -4, 14, 0.03)),
  sit_down: { duration: 0.9, loop: false, keys: [[0, STAND], [0.45, at(SIT, { spine: [22, 0, 0], _hips: [0, -0.18, -0.02] })], [0.9, SIT]] },
  stand_up: { duration: 0.9, loop: false, keys: [[0, SIT], [0.45, at(SIT, { spine: [24, 0, 0], _hips: [0, -0.16, -0.02] })], [0.9, STAND]] },
  sit_idle: cycle(4, 8, (p) => at(SIT, { chest: [1.5 * S(p), 0, 0], head: [3 * S(p + 1), 6 * S(p * 0.5), 0], leftUpperArm: [-20, 0, -70], rightUpperArm: [-20, 0, 70], leftLowerArm: [0, -50, 0], rightLowerArm: [0, 50, 0] })),
  typing: cycle(0.9, 12, (p) => at(TYPE, {
    leftHand: [4 * S(p * 3), 0, -4 + 3 * S(p * 2)], rightHand: [4 * S(p * 3 + 1.3), 0, 4 + 3 * S(p * 2 + 0.7)],
    leftLowerArm: [0, -78 + 2 * S(p * 2), 0], rightLowerArm: [0, 78 + 2 * S(p * 2 + 1), 0],
    leftIndexProximal: [0, 0, -22 - 14 * Math.max(0, S(p * 4))], rightIndexProximal: [0, 0, 22 + 14 * Math.max(0, S(p * 4 + 2))],
    leftMiddleProximal: [0, 0, -22 - 14 * Math.max(0, S(p * 4 + 1))], rightMiddleProximal: [0, 0, 22 + 14 * Math.max(0, S(p * 4 + 3))],
    head: [10 + 1.5 * S(p), 2 * S(p * 0.5), 0],
  })),
  mouse: cycle(2.4, 12, (p) => at(TYPE, { rightUpperArm: [-30, 0, 70], rightLowerArm: [0, 70 + 5 * S(p), 0], rightHand: [0, 6 * S(p * 2), 4], head: [10, -6, 0], leftUpperArm: [-20, 0, -70], leftLowerArm: [0, -60, 0] })),
  reading: cycle(5, 10, (p) => at(SIT, { head: [24 + 2 * S(p), 0, 0], chest: [6, 0, 0], leftUpperArm: [-38, 0, -66], rightUpperArm: [-38, 0, 66], leftLowerArm: [0, -98, 0], rightLowerArm: [0, 98, 0], leftHand: [0, 20, 0], rightHand: [0, -20, 0] })),
  writing: cycle(1.6, 12, (p) => at(TYPE, { head: [22, -4, 0], rightUpperArm: [-30, 0, 74], rightLowerArm: [0, 74, 0], rightHand: [4 * S(p * 2), 6 * S(p), 6], ...curl(40, "right"), leftUpperArm: [-26, 0, -78], leftLowerArm: [0, -70, 0] })),
  talking: cycle(3, 12, (p) => at(STAND, { head: [3 * S(p * 2), 6 * S(p), 0], rightUpperArm: [-25 - 10 * S(p), 0, 62], rightLowerArm: [0, 55 + 15 * S(p * 2), 0], leftUpperArm: [-10, 0, -70 + 6 * S(p + 1)], leftLowerArm: [0, -30, 0], chest: [0, 4 * S(p), 0] })),
  listening: cycle(4, 8, (p) => at(STAND, { head: [6 + 4 * Math.max(0, S(p * 2)), 0, 5], leftUpperArm: [-12, 0, -60], rightUpperArm: [-12, 0, 60], leftLowerArm: [0, -95, 0], rightLowerArm: [0, 95, 0] })),
  meeting: cycle(3.2, 12, (p) => at(SIT, { head: [4 + 3 * S(p * 2), 8 * S(p), 0], rightUpperArm: [-34, 0, 66], rightLowerArm: [0, 70 + 15 * S(p * 2), 0], leftUpperArm: [-30, 0, -70], leftLowerArm: [0, -75, 0], chest: [4, 3 * S(p), 0] })),
  drinking: { duration: 5, loop: true, keys: [[0, at(STAND, { rightUpperArm: [-20, 0, 66], rightLowerArm: [0, 80, 0] })], [1.6, at(STAND, { rightUpperArm: [-20, 0, 66], rightLowerArm: [0, 80, 0] })], [2.3, at(STAND, { rightUpperArm: [-40, 0, 40], rightLowerArm: [0, 135, 0], head: [-10, 0, 0] })], [3.3, at(STAND, { rightUpperArm: [-40, 0, 40], rightLowerArm: [0, 135, 0], head: [-10, 0, 0] })], [4.2, at(STAND, { rightUpperArm: [-20, 0, 66], rightLowerArm: [0, 80, 0] })], [5, at(STAND, { rightUpperArm: [-20, 0, 66], rightLowerArm: [0, 80, 0] })]] },
  eating: cycle(3, 8, (p) => at(TYPE, { head: [16 - 8 * Math.max(0, S(p)), 0, 0], rightUpperArm: [-34 - 14 * Math.max(0, S(p)), 0, 56], rightLowerArm: [0, 95 + 35 * Math.max(0, S(p)), 0], leftUpperArm: [-24, 0, -74], leftLowerArm: [0, -70, 0] })),
  billiards: cycle(3, 12, (p) => at(STAND, { spine: [38, 0, 0], chest: [12, 0, 0], head: [-26, 0, 0], leftUpperLeg: [-14, 0, 0], leftLowerLeg: [16, 0, 0], leftUpperArm: [-62, 0, -40], leftLowerArm: [0, -20, 0], rightUpperArm: [-10 + 14 * Math.max(0, S(p * 2)), 0, 60], rightLowerArm: [0, 80 - 30 * Math.max(0, S(p * 2)), 0], _hips: [0, -0.04, -0.06] })),
  resting: cycle(6, 8, (p) => at(SIT, { spine: [-14, 0, 0], chest: [-6 + 1.5 * S(p), 0, 0], head: [-4, 10, 0], leftUpperArm: [-14, 0, -62], rightUpperArm: [-14, 0, 62], leftLowerArm: [0, -40, 0], rightLowerArm: [0, 40, 0], _hips: [0, -0.3, -0.08] })),
  /** Salat sequence: qiyam → ruku → i'tidal → sujud → sitting → sujud → stand. */
  praying: {
    duration: 16, loop: true, keys: [
      [0, at(STAND, { leftUpperArm: [-30, 0, -40], rightUpperArm: [-30, 0, 40], leftLowerArm: [0, -110, 0], rightLowerArm: [0, 110, 0], head: [12, 0, 0] })],
      [3, at(STAND, { leftUpperArm: [-30, 0, -40], rightUpperArm: [-30, 0, 40], leftLowerArm: [0, -110, 0], rightLowerArm: [0, 110, 0], head: [12, 0, 0] })],
      [4, at(STAND, { spine: [55, 0, 0], chest: [30, 0, 0], head: [5, 0, 0], leftUpperArm: [-60, 0, -70], rightUpperArm: [-60, 0, 70], _hips: [0, 0, -0.05] })],
      [6, at(STAND, { spine: [55, 0, 0], chest: [30, 0, 0], head: [5, 0, 0], leftUpperArm: [-60, 0, -70], rightUpperArm: [-60, 0, 70], _hips: [0, 0, -0.05] })],
      [7, STAND],
      [8.5, at(STAND, { leftUpperLeg: [-120, 0, 6], rightUpperLeg: [-120, 0, -6], leftLowerLeg: [150, 0, 0], rightLowerLeg: [150, 0, 0], spine: [70, 0, 0], chest: [30, 0, 0], head: [20, 0, 0], leftUpperArm: [-140, 0, -50], rightUpperArm: [-140, 0, 50], _hips: [0, -0.42, -0.12] })],
      [10.5, at(STAND, { leftUpperLeg: [-120, 0, 6], rightUpperLeg: [-120, 0, -6], leftLowerLeg: [150, 0, 0], rightLowerLeg: [150, 0, 0], spine: [70, 0, 0], chest: [30, 0, 0], head: [20, 0, 0], leftUpperArm: [-140, 0, -50], rightUpperArm: [-140, 0, 50], _hips: [0, -0.42, -0.12] })],
      [11.5, at(STAND, { leftUpperLeg: [-100, 0, 4], rightUpperLeg: [-100, 0, -4], leftLowerLeg: [165, 0, 0], rightLowerLeg: [165, 0, 0], spine: [6, 0, 0], leftUpperArm: [-30, 0, -70], rightUpperArm: [-30, 0, 70], leftLowerArm: [0, -40, 0], rightLowerArm: [0, 40, 0], _hips: [0, -0.5, 0] })],
      [13.5, at(STAND, { leftUpperLeg: [-100, 0, 4], rightUpperLeg: [-100, 0, -4], leftLowerLeg: [165, 0, 0], rightLowerLeg: [165, 0, 0], spine: [6, 0, 0], leftUpperArm: [-30, 0, -70], rightUpperArm: [-30, 0, 70], leftLowerArm: [0, -40, 0], rightLowerArm: [0, 40, 0], _hips: [0, -0.5, 0] })],
      [15, at(STAND, { spine: [20, 0, 0], _hips: [0, -0.2, 0] })],
      [16, at(STAND, { leftUpperArm: [-30, 0, -40], rightUpperArm: [-30, 0, 40], leftLowerArm: [0, -110, 0], rightLowerArm: [0, 110, 0], head: [12, 0, 0] })],
    ],
  },
  door_open: { duration: 1.4, loop: false, keys: [[0, STAND], [0.5, at(STAND, { rightUpperArm: [-60, 0, 50], rightLowerArm: [0, 20, 0], ...curl(50, "right") })], [1.0, at(STAND, { rightUpperArm: [-40, 20, 60], rightLowerArm: [0, 40, 0], ...curl(50, "right"), spine: [0, -10, 0] })], [1.4, STAND]] },
  /** Seated, reading the monitor: hands resting near the keyboard (IK places them), slow head motion. */
  monitor_read: cycle(6, 8, (p) => at(TYPE, { head: [4 + 2 * S(p), 4 * S(p * 0.5), 0], chest: [2, 0, 0] })),
  /** Seated, thinking: lean back slightly, right hand towards the chin, head tilt. */
  thinking: cycle(7, 8, (p) => at(SIT, { spine: [-4, 0, 0], head: [-6 + 2 * S(p), 8, 6], rightUpperArm: [-58, 0, 52], rightLowerArm: [0, 128, 0], rightHand: [0, 0, 12], leftUpperArm: [-22, 0, -72], leftLowerArm: [0, -60, 0] })),
  /** Picked up by the CEO: playful, non-injurious struggle — alternating leg kicks, arms reaching for balance. */
  drag_struggle: cycle(0.9, 12, (p) => at(STAND, {
    leftUpperLeg: [-28 * S(p) - 8, 0, 4], rightUpperLeg: [28 * S(p) - 8, 0, -4],
    leftLowerLeg: [30 + 28 * Math.max(0, S(p + 1.2)), 0, 0], rightLowerLeg: [30 + 28 * Math.max(0, S(p + 1.2 + Math.PI)), 0, 0],
    leftUpperArm: [-35 - 20 * S(p * 2), 0, -28 + 18 * S(p)], rightUpperArm: [-35 - 20 * S(p * 2 + 1), 0, 28 + 18 * S(p + 1.5)],
    leftLowerArm: [0, -35 - 20 * Math.max(0, S(p * 2)), 0], rightLowerArm: [0, 35 + 20 * Math.max(0, S(p * 2 + 1)), 0],
    spine: [-6, 10 * S(p), 0], chest: [-4, -8 * S(p), 0], head: [8 + 6 * S(p * 2), 14 * S(p + 0.8), 0],
  })),
  /** Set down after a drag: knees absorb the drop, then stand. */
  landing: { duration: 0.9, loop: false, keys: [
    [0, at(STAND, { leftUpperArm: [-30, 0, -40], rightUpperArm: [-30, 0, 40], leftUpperLeg: [-14, 0, 0], rightUpperLeg: [-14, 0, 0], leftLowerLeg: [20, 0, 0], rightLowerLeg: [20, 0, 0] })],
    [0.25, at(STAND, { leftUpperLeg: [-38, 0, 4], rightUpperLeg: [-38, 0, -4], leftLowerLeg: [62, 0, 0], rightLowerLeg: [62, 0, 0], spine: [18, 0, 0], leftUpperArm: [-20, 0, -45], rightUpperArm: [-20, 0, 45], _hips: [0, -0.14, 0] })],
    [0.9, STAND],
  ] },
  /** After being released: straighten clothing at the chest, look down, settle. */
  recover: { duration: 1.6, loop: false, keys: [
    [0, STAND],
    [0.45, at(STAND, { head: [16, 0, 0], leftUpperArm: [-38, 0, -48], rightUpperArm: [-38, 0, 48], leftLowerArm: [0, -112, 0], rightLowerArm: [0, 112, 0] })],
    [1.0, at(STAND, { head: [14, 0, 0], leftUpperArm: [-42, 0, -46], rightUpperArm: [-42, 0, 46], leftLowerArm: [0, -104, 0], rightLowerArm: [0, 104, 0], chest: [-3, 0, 0] })],
    [1.6, STAND],
  ] },
  /** Turning on the spot: small alternating steps while the body yaws (no sliding feet). */
  turn_step: cycle(0.8, 12, (p) => at(STAND, {
    leftUpperLeg: [-16 * Math.max(0, S(p)), 0, 2], rightUpperLeg: [-16 * Math.max(0, -S(p)), 0, -2],
    leftLowerLeg: [26 * Math.max(0, S(p)), 0, 0], rightLowerLeg: [26 * Math.max(0, -S(p)), 0, 0],
    leftUpperArm: [6 * S(p), 0, -73], rightUpperArm: [-6 * S(p), 0, 73],
    spine: [2, 0, 2 * S(p)], _hips: [0, -0.012 * Math.abs(S(p)), 0],
  })),
  /** Standing fidgets (one-shot, start and end in STAND so they blend with idle). */
  idle_shift: { duration: 3.6, loop: false, keys: [
    [0, STAND],
    [0.9, at(STAND, { _hips: [0.035, -0.012, 0], leftUpperLeg: [0, 0, -3], rightUpperLeg: [-8, 0, -5], rightLowerLeg: [14, 0, 0], rightFoot: [-4, 0, 0], spine: [0, 0, -3], chest: [0, 0, -1.5], head: [0, 0, 3] })],
    [2.6, at(STAND, { _hips: [0.035, -0.012, 0], leftUpperLeg: [0, 0, -3], rightUpperLeg: [-8, 0, -5], rightLowerLeg: [14, 0, 0], rightFoot: [-4, 0, 0], spine: [0, 0, -3], chest: [0, 0, -1.5], head: [2, 6, 3] })],
    [3.6, STAND],
  ] },
  idle_look: { duration: 4, loop: false, keys: [
    [0, STAND],
    [0.8, at(STAND, { head: [2, 32, 0], neck: [0, 8, 0], chest: [0, 8, 0] })],
    [1.6, at(STAND, { head: [2, 32, 0], neck: [0, 8, 0], chest: [0, 8, 0] })],
    [2.5, at(STAND, { head: [4, -30, 0], neck: [0, -8, 0], chest: [0, -6, 0] })],
    [3.2, at(STAND, { head: [4, -30, 0], neck: [0, -8, 0], chest: [0, -6, 0] })],
    [4, STAND],
  ] },
  idle_watch: { duration: 2.8, loop: false, keys: [
    [0, STAND],
    [0.7, at(STAND, { leftUpperArm: [-20, 0, -68], leftLowerArm: [0, -104, 0], leftHand: [0, 0, -10], head: [26, 12, 0], neck: [6, 0, 0] })],
    [1.9, at(STAND, { leftUpperArm: [-20, 0, -68], leftLowerArm: [0, -104, 0], leftHand: [0, 0, -10], head: [28, 12, 0], neck: [6, 0, 0] })],
    [2.8, STAND],
  ] },
  idle_stretch: { duration: 3.4, loop: false, keys: [
    [0, STAND],
    [1.0, at(STAND, { leftUpperArm: [-8, 0, 76], rightUpperArm: [-8, 0, -76], leftLowerArm: [0, -24, 0], rightLowerArm: [0, 24, 0], chest: [-8, 0, 0], spine: [-4, 0, 0], head: [-14, 0, 0], ...curl(30) })],
    [1.9, at(STAND, { leftUpperArm: [-8, 0, 78], rightUpperArm: [-8, 0, -74], leftLowerArm: [0, -20, 0], rightLowerArm: [0, 28, 0], chest: [-6, 0, 5], spine: [-3, 0, 6], head: [-10, 0, 4], ...curl(30) })],
    [2.5, at(STAND, { leftUpperArm: [-6, 0, 74], rightUpperArm: [-6, 0, -78], leftLowerArm: [0, -28, 0], rightLowerArm: [0, 20, 0], chest: [-6, 0, -5], spine: [-3, 0, -6], head: [-10, 0, -4], ...curl(30) })],
    [3.4, STAND],
  ] },
  /** Seated stretch at the desk: from the typing posture, arms overhead and lean back, then back to the keyboard. */
  sit_stretch: { duration: 3.4, loop: false, keys: [
    [0, TYPE],
    [1.0, at(SIT, { leftUpperArm: [-12, 0, 74], rightUpperArm: [-12, 0, -74], leftLowerArm: [0, -26, 0], rightLowerArm: [0, 26, 0], spine: [-12, 0, 0], chest: [-6, 0, 0], head: [-12, 0, 0], ...curl(30) })],
    [2.1, at(SIT, { leftUpperArm: [-12, 0, 76], rightUpperArm: [-12, 0, -76], leftLowerArm: [0, -22, 0], rightLowerArm: [0, 22, 0], spine: [-14, 0, 0], chest: [-7, 0, 0], head: [-14, 0, 0], ...curl(30) })],
    [3.4, TYPE],
  ] },
  waiting: cycle(5, 10, (p) => at(STAND, { head: [8, 10 * S(p * 0.5), 0], leftUpperArm: [-8, 0, -60], rightUpperArm: [-8, 0, 60], leftLowerArm: [0, -100, 0], rightLowerArm: [0, 100, 0], _hips: [0, 0, 0], spine: [0, 0, 2 * S(p)] })),
};

/** Behaviour states that are composed from clips (documented as such, not separate clips). */
/**
 * Transitions without a dedicated clip. Floor changes are walked both ways (CharacterLayer + behaviour.ts):
 * arrivals appear at the elevator (or the L1 entrance when coming from home), departures walk to the elevator
 * (or out of the L1 entrance when going home) before the character is removed. Doorways have automatic
 * sliding doors that open for any character in reach (scenes/Architecture SlidingDoors), so no push gesture is played.
 */
export const COMPOSED_STATES = {
  elevator_exit: "appear at the floor's elevator interaction point (or the L1 entrance from home) → walk to target (implemented)",
  elevator_enter: "walk to the elevator (or the L1 entrance when going home) → removed from the floor (implemented)",
  open_door: "automatic sliding doors part when a character is within reach of the doorway (implemented; the manual door_open clip stays available)",
} as const;

const DEG = Math.PI / 180;
const BONE_ORDER = new Set<string>();

/** Builds (and caches on the template) a THREE.AnimationClip for a clip id. */
export function getClip(t: VrmTemplate, id: string): THREE.AnimationClip {
  const hit = t.clips.get(id);
  if (hit) return hit;
  const def = CLIPS[id] ?? CLIPS.idle!;
  const bones = new Set<string>();
  for (const [, pose] of def.keys) for (const b of Object.keys(pose)) if (b !== "_hips") bones.add(b);
  const tracks: THREE.KeyframeTrack[] = [];
  const times = def.keys.map(([time]) => time);
  const tmp = new THREE.Quaternion(), d = new THREE.Quaternion(), inv = new THREE.Quaternion(), e = new THREE.Euler();
  for (const b of bones) {
    const rest = t.bones[b as VRMHumanBoneName];
    if (!rest) continue;
    BONE_ORDER.add(b);
    const values: number[] = [];
    let last: E = [0, 0, 0];
    for (const [, pose] of def.keys) {
      const deg = (pose[b as VRMHumanBoneName] as E | undefined) ?? last;
      last = deg;
      d.setFromEuler(e.set(deg[0] * DEG, deg[1] * DEG, deg[2] * DEG, "XYZ"));
      inv.copy(rest.parentWorld).invert();
      tmp.copy(inv).multiply(d).multiply(rest.parentWorld).multiply(rest.rest);
      values.push(tmp.x, tmp.y, tmp.z, tmp.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${rest.node}.quaternion`, times, values));
  }
  const hips = t.bones.hips;
  if (hips) {
    const scale = t.hipsHeight / 0.9; // authored for a ~0.9 m hip height
    const off = new THREE.Vector3();
    const values: number[] = [];
    let last: E = [0, 0, 0];
    for (const [, pose] of def.keys) {
      const o = pose._hips ?? last;
      last = o;
      // offsets are authored in world metres; convert into the hips' parent space (e.g. a cm-scaled Mixamo armature)
      off.set(o[0] * scale, o[1] * scale, o[2] * scale).applyMatrix3(t.hipsParentInv);
      values.push(hips.restPos.x + off.x, hips.restPos.y + off.y, hips.restPos.z + off.z);
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${hips.node}.position`, times, values));
  }
  const clip = new THREE.AnimationClip(id, def.duration, tracks);
  t.clips.set(id, clip);
  return clip;
}

export const REQUIRED_ANIMATIONS = [
  "idle", "walk", "run", "sit_down", "sit_idle", "stand_up", "typing", "mouse", "reading", "writing", "talking", "listening", "meeting",
  "drinking", "eating", "billiards", "resting", "praying", "door_open", "stairs_up", "stairs_down",
] as const;
