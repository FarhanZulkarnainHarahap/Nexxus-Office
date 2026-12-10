import { create } from "zustand";
import { daylight, PINNED_HOUR } from "@/three/world/daylight";

export type CameraMode = "isometric" | "free";
export type GraphicsPreset = "low" | "medium" | "high" | "ultra";
export type WallMode = "cutaway" | "up" | "down";
/** Lighting follows the company clock (auto) or is pinned to day / night by the owner. */
export type LightMode = "auto" | "day" | "night";

/** One-shot camera commands issued by the top bar and consumed by the CameraRig. */
export type CameraCommand = { id: number; kind: "rotate-left" | "rotate-right" | "zoom-in" | "zoom-out" | "reset" | "focus" | "city" | "office"; target?: [number, number, number]; zoom?: number };

/** Dashboard panels that open from the dock rail beside the 3D viewport. */
export type DockId = "employees" | "activity" | "projects" | "tasks" | "ai" | "build";
/** At most this many dock panels are open at once (stacked), so each stays readable. */
export const DOCK_MAX_OPEN = 2;

type UIState = {
  sidebarCollapsed: boolean;
  /** Open dock panels, oldest first. */
  dock: DockId[];
  toggleDock: (id: DockId) => void;
  openDock: (id: DockId) => void;
  closeDock: (id: DockId) => void;
  officeId: string | null;
  activeFloorLevel: number;
  cameraMode: CameraMode;
  cameraCommand: CameraCommand | null;
  night: boolean;
  lightMode: LightMode;
  /** Local hour (0–24) driving sun, sky and lamps; see three/world/daylight.ts. */
  sunHour: number;
  /** Company IANA timezone from the world clock (null until known → browser zone). */
  timezone: string | null;
  graphics: GraphicsPreset;
  wallMode: WallMode;
  showStats: boolean;
  /** Diagnostics only (set via window.__nexxusUI for performance measurement): max characters rendered. */
  characterLimit: number | null;
  ceilings: boolean;
  /** 0 = full detail, 1 = zoomed-out LOD (set by the camera rig). */
  lod: 0 | 1;
  /** Zoomed out to the city: full HQ exterior shown, interior labels hidden (set by the camera rig). */
  overview: boolean;
  selectedEmployeeId: string | null;
  selectedObjectId: string | null;
  hoveredObjectId: string | null;
  selectedRoomId: string | null;
  /** Interior Designer option being previewed (ghost objects, not saved). */
  previewObjects: { assetId: string; x: number; y: number; z: number; rotationY: number }[] | null;

  buildMode: boolean;
  buildCategory: string;
  placingAssetId: string | null;
  placingRotation: number;
  gridSnap: boolean;

  toggleSidebar: () => void;
  setOffice: (id: string) => void;
  setFloor: (level: number) => void;
  setCameraMode: (m: CameraMode) => void;
  camera: (kind: CameraCommand["kind"], target?: CameraCommand["target"], zoom?: number) => void;
  toggleNight: () => void;
  setLightMode: (m: LightMode) => void;
  /** Clock tick from useDaylightClock; only applied in auto mode. */
  setSunHour: (h: number) => void;
  setGraphics: (g: GraphicsPreset) => void;
  setWallMode: (m: WallMode) => void;
  toggleStats: () => void;
  toggleCeilings: () => void;
  selectEmployee: (id: string | null) => void;
  selectObject: (id: string | null) => void;
  hoverObject: (id: string | null) => void;
  selectRoom: (id: string | null) => void;
  setPreview: (objs: UIState["previewObjects"]) => void;
  setBuildMode: (on: boolean) => void;
  setBuildCategory: (c: string) => void;
  startPlacing: (assetId: string | null) => void;
  rotatePlacing: () => void;
  toggleGridSnap: () => void;
};

let cmdId = 0;

const withDock = (open: DockId[], id: DockId) => (open.includes(id) ? open : [...open, id].slice(-DOCK_MAX_OPEN));

export const useUI = create<UIState>((set) => ({
  sidebarCollapsed: false,
  dock: ["employees"],
  toggleDock: (id) => set((s) => ({ dock: s.dock.includes(id) ? s.dock.filter((d) => d !== id) : withDock(s.dock, id) })),
  openDock: (id) => set((s) => ({ dock: withDock(s.dock, id) })),
  closeDock: (id) => set((s) => ({ dock: s.dock.filter((d) => d !== id) })),
  officeId: null,
  activeFloorLevel: 1,
  cameraMode: "isometric",
  cameraCommand: null,
  night: false,
  lightMode: "auto",
  sunHour: PINNED_HOUR.day,
  timezone: null,
  graphics: "high",
  wallMode: "cutaway",
  showStats: false,
  characterLimit: null,
  ceilings: false,
  lod: 1,
  overview: false,
  selectedEmployeeId: null,
  selectedObjectId: null,
  hoveredObjectId: null,
  selectedRoomId: null,
  previewObjects: null,
  buildMode: false,
  buildCategory: "all",
  placingAssetId: null,
  placingRotation: 0,
  gridSnap: true,

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setOffice: (officeId) => set({ officeId }),
  setFloor: (activeFloorLevel) => set({ activeFloorLevel, selectedObjectId: null }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  camera: (kind, target, zoom) => set({ cameraCommand: { id: ++cmdId, kind, target, zoom } }),
  toggleNight: () => set((s) => (s.night ? { lightMode: "day", night: false, sunHour: PINNED_HOUR.day } : { lightMode: "night", night: true, sunHour: PINNED_HOUR.night })),
  setLightMode: (lightMode) =>
    set(lightMode === "auto" ? { lightMode } : { lightMode, night: lightMode === "night", sunHour: PINNED_HOUR[lightMode] }),
  setSunHour: (h) => set((s) => (s.lightMode === "auto" ? { sunHour: h, night: daylight(h).night } : {})),
  setGraphics: (graphics) => set({ graphics }),
  setWallMode: (wallMode) => set({ wallMode }),
  toggleStats: () => set((s) => ({ showStats: !s.showStats })),
  toggleCeilings: () => set((s) => ({ ceilings: !s.ceilings })),
  selectEmployee: (selectedEmployeeId) => set({ selectedEmployeeId, selectedObjectId: null }),
  selectObject: (selectedObjectId) => set({ selectedObjectId, selectedEmployeeId: null }),
  hoverObject: (hoveredObjectId) => set({ hoveredObjectId }),
  selectRoom: (selectedRoomId) => set({ selectedRoomId, selectedObjectId: null }),
  setPreview: (previewObjects) => set({ previewObjects }),
  setBuildMode: (buildMode) => set({ buildMode, placingAssetId: null, selectedObjectId: null }),
  setBuildCategory: (buildCategory) => set({ buildCategory }),
  startPlacing: (placingAssetId) => set((s) => ({ placingAssetId, placingRotation: 0, buildMode: placingAssetId ? true : s.buildMode, selectedObjectId: null })),
  rotatePlacing: () => set((s) => ({ placingRotation: (s.placingRotation + Math.PI / 2) % (Math.PI * 2) })),
  toggleGridSnap: () => set((s) => ({ gridSnap: !s.gridSnap })),
}));

if (typeof window !== "undefined") {
  // Remember layout preferences (dock panels, sidebar) across reloads.
  const KEY = "nexxus.layout.v1";
  const DOCK_IDS: DockId[] = ["employees", "activity", "projects", "tasks", "ai", "build"];
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { dock?: DockId[]; sidebarCollapsed?: boolean } | null;
    if (saved) {
      useUI.setState({
        ...(Array.isArray(saved.dock) ? { dock: saved.dock.filter((d) => DOCK_IDS.includes(d)).slice(-DOCK_MAX_OPEN) } : {}),
        ...(typeof saved.sidebarCollapsed === "boolean" ? { sidebarCollapsed: saved.sidebarCollapsed } : {}),
      });
    }
  } catch {
    /* corrupted or unavailable storage: keep defaults */
  }
  useUI.subscribe((s, prev) => {
    if (s.dock !== prev.dock || s.sidebarCollapsed !== prev.sidebarCollapsed) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ dock: s.dock, sidebarCollapsed: s.sidebarCollapsed }));
      } catch {
        /* storage full or blocked */
      }
    }
  });
  // Exposed for automated visual tests (tools/screenshots/capture.mjs). Read/drive UI state only.
  (window as unknown as { __nexxusUI?: typeof useUI }).__nexxusUI = useUI;
}
