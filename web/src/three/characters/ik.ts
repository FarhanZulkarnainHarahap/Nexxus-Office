/**
 * Analytic two-bone IK (upper arm → forearm → hand) applied on top of the animation mixer's pose.
 * Works on any humanoid rig (VRM or Mixamo) because it operates on world-space bone positions and
 * converts world rotations back into each bone's local space. Bone lengths come from the rig itself,
 * so every character's proportions are handled without per-character constants.
 *
 *   - the elbow bends in the plane defined by a pole vector (down/out), never backwards
 *   - unreachable targets are clamped to 99 % of the arm length (no stretching)
 *   - `weight` blends between the animated pose (0) and the IK solution (1)
 */
import * as THREE from "three";

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pw = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _axis = new THREE.Vector3(), _n = new THREE.Vector3(), _pole = new THREE.Vector3(), _dir = new THREE.Vector3(), _elbow = new THREE.Vector3();

/** Rotate `bone` by a world-space rotation `qWorld` (keeps the parent untouched). */
export function rotateWorld(bone: THREE.Object3D, qWorld: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(_pw);
  // local' = inv(parentWorld) · qWorld · parentWorld · local
  const inv = _pw.clone().invert();
  bone.quaternion.premultiply(inv.multiply(qWorld).multiply(_pw));
  bone.updateMatrixWorld(true);
}

export type ArmChain = { upper: THREE.Object3D; lower: THREE.Object3D; hand: THREE.Object3D; side: 1 | -1 };

export function findArm(root: THREE.Object3D, names: { upper?: string; lower?: string; hand?: string }, side: 1 | -1): ArmChain | null {
  if (!names.upper || !names.lower || !names.hand) return null;
  const upper = root.getObjectByName(names.upper), lower = root.getObjectByName(names.lower), hand = root.getObjectByName(names.hand);
  return upper && lower && hand ? { upper, lower, hand, side } : null;
}

/**
 * Solve one arm towards a world-space target. `facing` is the character's forward direction in world
 * space (used for the elbow pole: elbows point down, slightly outward and back).
 */
export function solveArm(arm: ArmChain, target: THREE.Vector3, weight: number, forward: THREE.Vector3) {
  if (weight <= 0.001) return;
  arm.upper.getWorldPosition(_a);
  arm.lower.getWorldPosition(_b);
  arm.hand.getWorldPosition(_c);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
  if (l1 < 1e-4 || l2 < 1e-4) return;
  // blended target: start from the animated hand position
  _t.copy(_c).lerp(target, weight);
  _v1.subVectors(_t, _a);
  const dist = THREE.MathUtils.clamp(_v1.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.99);
  const dir = _dir.copy(_v1).normalize();
  _t.copy(_a).addScaledVector(dir, dist); // clamped target (no stretching)

  // desired elbow: in the plane of (shoulder→target) and the pole (down, slightly out and back)
  _pole.set(0, -1, 0).addScaledVector(_n.crossVectors(forward, _axis.set(0, 1, 0)).normalize(), -0.35 * arm.side).addScaledVector(forward, -0.25);
  const perp = _pole.addScaledVector(dir, -_pole.dot(dir)).normalize();
  const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const elbow = _elbow.copy(_a).addScaledVector(dir, l1 * cosA).addScaledVector(perp, l1 * sinA);

  // 1) upper arm: (shoulder→current elbow) → (shoulder→desired elbow)
  _v1.subVectors(_b, _a).normalize();
  _v2.subVectors(elbow, _a).normalize();
  _q.setFromUnitVectors(_v1, _v2);
  rotateWorld(arm.upper, _q);
  // 2) forearm: (elbow→current hand) → (elbow→target)
  arm.lower.getWorldPosition(_b);
  arm.hand.getWorldPosition(_c);
  _v1.subVectors(_c, _b).normalize();
  _v2.subVectors(_t, _b).normalize();
  _q.setFromUnitVectors(_v1, _v2);
  rotateWorld(arm.lower, _q);
}

/** Smoothly approach `to` (critically damped, frame-rate independent). */
export const approach = (from: number, to: number, dt: number, speed = 6) => from + (to - from) * (1 - Math.exp(-speed * dt));
