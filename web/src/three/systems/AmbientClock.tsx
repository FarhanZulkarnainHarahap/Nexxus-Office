"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { ambientTime } from "./ambient";

/** Advances the shared ambient-animation clock (screens, LEDs, trees, doors); frozen for reduced motion. */
export function AmbientClock() {
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame((_, dt) => {
    if (!reduced) ambientTime.value += Math.min(dt, 0.1);
  });
  return null;
}
