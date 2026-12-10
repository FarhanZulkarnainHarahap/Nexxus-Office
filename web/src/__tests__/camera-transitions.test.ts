import { describe, expect, it } from "vitest";
import { ISO_AZIMUTH, ISO_POLAR, cityPose, fitZoom, officePose, snapIsoAzimuth } from "@/three/cameras/transitions";

const Q = Math.PI / 2;

describe("camera transitions", () => {
  it("snaps to the nearest isometric quarter, keeping the user's rotation", () => {
    expect(snapIsoAzimuth(ISO_AZIMUTH)).toBeCloseTo(ISO_AZIMUTH);
    expect(snapIsoAzimuth(ISO_AZIMUTH + 0.6)).toBeCloseTo(ISO_AZIMUTH);
    expect(snapIsoAzimuth(ISO_AZIMUTH + Q - 0.3)).toBeCloseTo(ISO_AZIMUTH + Q);
    expect(snapIsoAzimuth(ISO_AZIMUTH - 3 * Q + 0.2)).toBeCloseTo(ISO_AZIMUTH - 3 * Q);
  });

  it("city pose pulls back, swings around and lifts within the iso polar limits", () => {
    const p = cityPose(ISO_AZIMUTH, true);
    expect(p.zoom).toBeLessThan(11); // below the overview threshold → overview labels/upper floors
    expect(p.azimuth - ISO_AZIMUTH).toBeCloseTo(Math.PI / 7);
    expect(p.polar).toBeLessThan(ISO_POLAR);
    expect(p.polar).toBeGreaterThanOrEqual(ISO_POLAR - 0.25);
    expect(cityPose(0, false).distance).toBeGreaterThan(95);
  });

  it("office pose lands on the active floor at a clean iso angle and fit zoom", () => {
    const zoom = fitZoom(1100, 640, 46);
    const p = officePose(ISO_AZIMUTH + Math.PI / 7, true, 7.2, zoom);
    expect(p.target).toEqual([0, 7.2, 0]);
    expect(p.azimuth).toBeCloseTo(ISO_AZIMUTH);
    expect(p.polar).toBeCloseTo(ISO_POLAR);
    expect(p.zoom).toBeCloseTo(Math.min(1100 / (46 * 0.68), 640 / (46 * 0.49)));
    expect(p.zoom).toBeGreaterThan(11);
  });
});
