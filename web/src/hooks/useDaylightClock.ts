"use client";
import { useEffect } from "react";
import { useWorldClock } from "@/services/commands";
import { useUI } from "@/stores/ui";
import { localHour } from "@/three/world/daylight";

/**
 * Drives the 3D day–night cycle from the company world clock (server time + company timezone).
 * Guests (no clock access) follow the browser's local time. Pinned day/night modes ignore the clock.
 */
export function useDaylightClock() {
  const { data: clock } = useWorldClock();
  const mode = useUI((s) => s.lightMode);
  const serverNow = clock?.now, timezone = clock?.timezone;
  useEffect(() => {
    if (timezone && useUI.getState().timezone !== timezone) useUI.setState({ timezone });
  }, [timezone]);
  useEffect(() => {
    if (mode !== "auto") return;
    const skew = serverNow ? new Date(serverNow).getTime() - Date.now() : 0;
    const tick = () => useUI.getState().setSunHour(localHour(new Date(Date.now() + skew), timezone));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [mode, serverNow, timezone]);
}
