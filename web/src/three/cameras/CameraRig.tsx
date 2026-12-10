"use client";

import { useEffect, useRef, useState } from "react";
import { CameraControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import CameraControlsImpl from "camera-controls";
import { useCharacters } from "@/stores/characters";
import * as THREE from "three";
import { useUI } from "@/stores/ui";

import { CINEMATIC_SMOOTH, ISO_AZIMUTH, ISO_POLAR, NAV_SMOOTH, cityPose, fitZoom, officePose, type CameraPose } from "./transitions";

/**
 * Isometric (orthographic) and free (perspective) cameras with smooth, damped transitions.
 * Top-bar commands arrive through the UI store as one-shot `cameraCommand`s.
 */
export function CameraRig({ floorY, span = 40 }: { floorY: number; span?: number }) {
  const mode = useUI((s) => s.cameraMode);
  const command = useUI((s) => s.cameraCommand);
  const buildMode = useUI((s) => s.buildMode);
  // drei recreates the controls when the default camera changes, so track the live instance.
  const [controls, setControls] = useState<CameraControlsImpl | null>(null);
  const size = useThree((s) => s.size);
  const iso = mode === "isometric";

  // Initial / mode-change framing.
  useEffect(() => {
    const c = controls;
    if (!c) return;
    if (iso) {
      void c.setLookAt(30, 30 + floorY, 30, 0, floorY, 0, false);
      void c.rotateTo(ISO_AZIMUTH, ISO_POLAR, false);
    } else {
      void c.setLookAt(16, 13 + floorY, 18, 0, floorY, 0, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls]);

  // Fit the office to the viewport (re-run on resize) until the user zooms manually.
  const userZoomed = useRef(false);
  useEffect(() => {
    const c = controls;
    if (!c || !iso || userZoomed.current || size.width < 50) return;
    void c.zoomTo(fitZoom(size.width, size.height, span), false);
  }, [controls, iso, size.width, size.height, span]);
  useEffect(() => {
    const c = controls;
    if (!c) return;
    const onWheel = () => (userZoomed.current = true);
    c.addEventListener("controlstart", onWheel);
    return () => c.removeEventListener("controlstart", onWheel);
  }, [controls]);

  // Level of detail: full-detail GLBs only once the camera is close enough to see the difference.
  useEffect(() => {
    const c = controls;
    if (!c) return;
    const update = () => {
      const near = iso ? c.camera.zoom > 75 : c.distance < 16;
      const lod = near ? 0 : 1;
      if (useUI.getState().lod !== lod) useUI.setState({ lod });
      const overview = iso ? c.camera.zoom < 11 : c.distance > 95;
      if (useUI.getState().overview !== overview) useUI.setState({ overview });
    };
    update();
    c.addEventListener("update", update);
    return () => c.removeEventListener("update", update);
  }, [controls, iso]);

  // Disable camera dragging while a character is being picked up and moved (§12); restore afterwards.
  const characterDrag = useCharacters((st) => st.dragging);
  const characterPress = useCharacters((st) => st.pressing);
  useEffect(() => setControlsEnabled(controls, !characterDrag && !characterPress), [controls, characterDrag, characterPress]);
  // Diagnostics: deterministic camera poses for screenshot comparisons (tools/screenshots/world-shots.mjs).
  useEffect(() => {
    if (typeof window !== "undefined") (window as unknown as { __nexxusCam?: CameraControlsImpl | null }).__nexxusCam = controls;
  }, [controls]);

  // Follow floor changes vertically.
  useEffect(() => {
    const c = controls;
    if (!c) return;
    const target = c.getTarget(new THREE.Vector3());
    void c.moveTo(target.x, floorY, target.z, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorY]);

  useEffect(() => {
    const c = controls;
    if (!c || !command) return;
    switch (command.kind) {
      case "rotate-left":
        void c.rotate(-Math.PI / 2, 0, true);
        break;
      case "rotate-right":
        void c.rotate(Math.PI / 2, 0, true);
        break;
      case "zoom-in":
        userZoomed.current = true;
        if (iso) void c.zoomTo(c.camera.zoom * 1.25, true);
        else void c.dolly(4, true);
        break;
      case "zoom-out":
        userZoomed.current = true;
        if (iso) void c.zoomTo(c.camera.zoom / 1.25, true);
        else void c.dolly(-4, true);
        break;
      case "reset":
        void c.setLookAt(30, 30 + floorY, 30, 0, floorY, 0, true);
        break;
      case "city":
        void cinematic(c, cityPose(c.azimuthAngle, iso), iso);
        break;
      case "office":
        userZoomed.current = false;
        void cinematic(c, officePose(c.azimuthAngle, iso, floorY, fitZoom(size.width, size.height, span)), iso);
        break;
      case "focus":
        if (command.target) {
          const t = new THREE.Vector3();
          c.getTarget(t);
          const p = c.getPosition(new THREE.Vector3());
          const off = p.sub(t);
          void c.setLookAt(command.target[0] + off.x, floorY + off.y, command.target[2] + off.z, command.target[0], floorY, command.target[2], true);
          if (command.zoom) {
            userZoomed.current = true;
            if (iso) void c.zoomTo(command.zoom, true);
            else void c.dollyTo(Math.max(4, 60 / command.zoom * 2.2), true);
          }
        }
        break;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- size/span are read at command time only
  }, [command, iso, floorY, controls]);

  return (
    <>
      {iso ? (
        <OrthographicCamera makeDefault position={[30, 30, 30]} zoom={30} near={-500} far={900} />
      ) : (
        <PerspectiveCamera makeDefault position={[16, 13, 18]} fov={42} near={0.1} far={1200} />
      )}
      <CameraControls
        key={mode}
        ref={setControls}
        makeDefault
        minPolarAngle={iso ? ISO_POLAR - 0.25 : 0.15}
        maxPolarAngle={iso ? ISO_POLAR + 0.15 : 1.42}
        minZoom={3}
        maxZoom={140}
        minDistance={4}
        maxDistance={200}
        smoothTime={NAV_SMOOTH}
        draggingSmoothTime={0.12}
        dollyToCursor
        mouseButtons={{
          left: buildMode ? CameraControlsImpl.ACTION.NONE : CameraControlsImpl.ACTION.ROTATE,
          middle: iso ? CameraControlsImpl.ACTION.ZOOM : CameraControlsImpl.ACTION.DOLLY,
          right: CameraControlsImpl.ACTION.TRUCK,
          wheel: iso ? CameraControlsImpl.ACTION.ZOOM : CameraControlsImpl.ACTION.DOLLY,
        }}
      />
    </>
  );
}

/** One continuous eased move (target, orbit and zoom together), then back to normal navigation damping. */
async function cinematic(c: CameraControlsImpl, pose: CameraPose, iso: boolean) {
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animate = !reduced;
  c.smoothTime = CINEMATIC_SMOOTH;
  try {
    await Promise.all([
      c.moveTo(...pose.target, animate),
      c.rotateTo(pose.azimuth, pose.polar, animate),
      iso ? c.zoomTo(pose.zoom, animate) : c.dollyTo(pose.distance, animate),
    ]);
  } finally {
    c.smoothTime = NAV_SMOOTH;
  }
}

function setControlsEnabled(c: CameraControlsImpl | null, enabled: boolean) {
  if (c) c.enabled = enabled;
}
