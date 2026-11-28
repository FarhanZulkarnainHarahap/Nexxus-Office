"use client";

import { createContext, useContext, type RefObject } from "react";
import { Html } from "@react-three/drei";

/**
 * drei <Html> appends DOM nodes next to the canvas by default, inside R3F's React-managed
 * wrapper; React then trips over them on re-render (`removeChild` errors, missing labels).
 * All scene overlays portal into a dedicated, React-childless layer instead.
 */
export const OverlayContext = createContext<RefObject<HTMLDivElement | null> | null>(null);

export function OverlayHtml(props: React.ComponentProps<typeof Html>) {
  const portal = useContext(OverlayContext);
  return <Html {...props} portal={(portal ?? undefined) as React.RefObject<HTMLElement> | undefined} />;
}
