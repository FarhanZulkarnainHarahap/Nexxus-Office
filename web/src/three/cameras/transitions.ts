/**
 * Cinematic office ⇄ city camera poses (pure maths, unit-tested). CameraRig eases into them with a
 * longer smoothTime than ordinary navigation, so the move reads as one continuous shot:
 *   city   — pull back over the whole district, swinging ~25° around and lifting the view,
 *   office — come back down onto the active floor, landing on the nearest clean isometric angle.
 */
export const ISO_POLAR = Math.atan(Math.SQRT2); // ≈ 54.7°, true isometric elevation
export const ISO_AZIMUTH = Math.PI / 4;
export const NAV_SMOOTH = 0.28;
export const CINEMATIC_SMOOTH = 0.85;

/** Nearest isometric azimuth (π/4 + k·π/2) — keeps whichever quarter the user had rotated to. */
export function snapIsoAzimuth(azimuth: number) {
  const k = Math.round((azimuth - ISO_AZIMUTH) / (Math.PI / 2));
  return ISO_AZIMUTH + k * (Math.PI / 2);
}

export type CameraPose = { target: [number, number, number]; azimuth: number; polar: number; zoom: number; distance: number };

/** Zoom that fits a floor of `span` (width + depth) into the viewport — same formula as the initial framing. */
export const fitZoom = (width: number, height: number, span: number) => Math.min(width / (span * 0.68), height / (span * 0.49));

export function cityPose(azimuth: number, iso: boolean): CameraPose {
  return { target: [0, 4, 0], azimuth: azimuth + Math.PI / 7, polar: iso ? ISO_POLAR - 0.2 : 0.95, zoom: 5, distance: 150 };
}

export function officePose(azimuth: number, iso: boolean, floorY: number, zoom: number): CameraPose {
  return { target: [0, floorY, 0], azimuth: iso ? snapIsoAzimuth(azimuth) : azimuth, polar: iso ? ISO_POLAR : 0.9, zoom, distance: 32 };
}
