"use client";

/**
 * Build Mode inspector (floating over the viewport): edits the selected object (numeric transform,
 * asset replacement) or the selected room (size, position, materials, wall style, doors), and shows
 * the live navigation check. All edits go through the undo/redo history and server validation.
 */
import { useMemo, useState } from "react";
import { AlertTriangle, Plus, Trash2, X } from "lucide-react";
import { useUI } from "@/stores/ui";
import { useFurniture, useLayout } from "@/services/queries";
import { useBuildActions } from "@/hooks/useBuildActions";
import { useRoomActions } from "@/hooks/useRoomActions";
import { validateReachability } from "@/three/systems/navigation";
import type { FurnitureAsset, Room } from "@/types/api";

const FLOORS = ["wood-oak", "wood-walnut", "parquet", "marble-white", "tile-terrazzo", "carpet", "carpet-sage", "tile-raised", "concrete"];
const num = "h-7 w-full rounded-md border border-line bg-bg/70 px-2 text-[12px] outline-none focus:border-accent/60";
type Door = NonNullable<Room["doors"]>[number];

export function BuildInspector() {
  const buildMode = useUI((s) => s.buildMode);
  const officeId = useUI((s) => s.officeId) ?? undefined;
  const level = useUI((s) => s.activeFloorLevel);
  const objectId = useUI((s) => s.selectedObjectId);
  const roomId = useUI((s) => s.selectedRoomId);
  const selectRoom = useUI((s) => s.selectRoom);
  const { data: layout } = useLayout(officeId);
  const { data: catalog } = useFurniture();
  const assets = useMemo(() => new Map((catalog ?? []).map((a) => [a.id, a])), [catalog]);
  const floor = layout?.floors.find((f) => f.level === level);
  const obj = floor?.objects.find((o) => o.id === objectId);
  const room = floor?.rooms.find((r) => r.id === roomId);
  const objects = useBuildActions(officeId);
  const rooms = useRoomActions(officeId);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
    } catch (e) {
      const details = (e as unknown as { details?: unknown }).details;
      setErr(e instanceof Error ? `${e.message}${details ? `: ${([] as unknown[]).concat(details).join("; ")}` : ""}` : "Failed");
    }
  };
  if (!buildMode || !floor) return null;
  // Live exit/accessibility check (A* from the elevator core to every room) — runs only in Build Mode.
  const nav = assets.size ? validateReachability(floor, assets) : null;

  return (
    <div className="absolute top-12 right-3 z-10 flex w-[270px] flex-col gap-2">
      {nav && !nav.ok && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-[#2a2010]/90 px-2.5 py-2 text-[11.5px] text-warning backdrop-blur-md">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> Not reachable from the elevator core: {nav.unreachable.join(", ")}
        </div>
      )}
      <button
        onClick={() => run(() => rooms.create(floor.id, { name: "New room", kind: "office", x: 0, z: 0, width: 4, depth: 4, doors: [{ edge: "south", at: 0, width: 1.1 }], floorMaterial: "wood-oak", wallMaterial: "glass" }))}
        className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-sidebar/85 px-2 py-1.5 text-[12px] text-muted backdrop-blur-md hover:text-fg"
      >
        <Plus className="size-3.5" /> Add room (4×4 m, floor centre)
      </button>
      {obj && assets.get(obj.assetId) && <ObjectPanel key={obj.id} obj={obj} asset={assets.get(obj.assetId)!} catalog={catalog ?? []} onApply={(b, l) => run(() => objects.update(obj, b, l))} />}
      {room && <RoomPanel key={room.id + JSON.stringify(room)} room={room} onClose={() => selectRoom(null)} onSave={(b) => run(() => rooms.update(room, b))} onDelete={() => run(async () => { await rooms.remove(room, floor.id); selectRoom(null); })} />}
      {!obj && !room && <p className="rounded-lg border border-line bg-sidebar/80 px-2.5 py-2 text-[11px] text-subtle backdrop-blur-md">Click furniture to inspect it · double-click a floor to edit its room.</p>}
      {err && <p className="rounded-lg bg-danger/90 px-2.5 py-1.5 text-[11px] text-white">{err}</p>}
    </div>
  );
}

function ObjectPanel({ obj, asset, catalog, onApply }: { obj: { x: number; y: number; z: number; rotationY: number; assetId: string }; asset: FurnitureAsset; catalog: FurnitureAsset[]; onApply: (b: Record<string, number | string>, label: string) => void }) {
  const [v, setV] = useState({ x: obj.x, z: obj.z, y: obj.y, rot: Math.round((obj.rotationY * 180) / Math.PI) });
  const same = catalog.filter((a) => a.category === asset.category && !a.aliasOf);
  return (
    <div className="rounded-lg border border-accent/40 bg-[#151225]/92 p-2.5 text-[12px] backdrop-blur-md">
      <div className="mb-1.5 font-semibold">{asset.name}</div>
      <div className="grid grid-cols-4 gap-1.5">
        {(["x", "z", "y", "rot"] as const).map((k) => (
          <label key={k} className="text-[10px] text-subtle uppercase">{k === "rot" ? "rot°" : k}<input type="number" step={k === "rot" ? 15 : 0.05} className={num} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></label>
        ))}
      </div>
      <button className="mt-2 w-full rounded-md bg-primary/80 py-1 text-[12px] font-medium text-white hover:bg-primary" onClick={() => onApply({ x: v.x, z: v.z, y: v.y, rotationY: (v.rot * Math.PI) / 180 }, "Move object")}>Apply transform</button>
      <label className="mt-2 block text-[10px] text-subtle uppercase">Replace with
        <select className={num} value={asset.id} onChange={(e) => onApply({ assetId: e.target.value }, "Replace object")}>
          {same.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
    </div>
  );
}

function RoomPanel({ room, onSave, onDelete, onClose }: { room: Room; onSave: (b: Partial<Room>) => void; onDelete: () => void; onClose: () => void }) {
  const [r, setR] = useState(room);
  const doors = (r.doors ?? []) as Door[];
  const setDoor = (i: number, d: Partial<Door>) => setR({ ...r, doors: doors.map((x, j) => (j === i ? { ...x, ...d } : x)) });
  return (
    <div className="rounded-lg border border-accent/40 bg-[#151225]/92 p-2.5 text-[12px] backdrop-blur-md">
      <div className="mb-1.5 flex items-center justify-between"><input className={`${num} font-semibold`} value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} /><button onClick={onClose} className="ml-1 text-subtle hover:text-fg" aria-label="Close"><X className="size-3.5" /></button></div>
      <div className="grid grid-cols-4 gap-1.5">
        {(["x", "z", "width", "depth"] as const).map((k) => (
          <label key={k} className="text-[10px] text-subtle uppercase">{k === "width" ? "W" : k === "depth" ? "D" : k}<input type="number" step={0.25} className={num} value={r[k]} onChange={(e) => setR({ ...r, [k]: Number(e.target.value) })} /></label>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <label className="text-[10px] text-subtle uppercase">Floor<select className={num} value={r.floorMaterial} onChange={(e) => setR({ ...r, floorMaterial: e.target.value })}>{FLOORS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label className="text-[10px] text-subtle uppercase">Walls<select className={num} value={r.wallMaterial === "solid" ? "solid" : "glass"} onChange={(e) => setR({ ...r, wallMaterial: e.target.value })}><option value="glass">glass</option><option value="solid">solid</option></select></label>
      </div>
      <div className="mt-1.5 text-[10px] text-subtle uppercase">Doors</div>
      {doors.map((d, i) => (
        <div key={i} className="mt-1 grid grid-cols-[1fr_1fr_1fr_auto] gap-1">
          <select className={num} value={d.edge} onChange={(e) => setDoor(i, { edge: e.target.value as Door["edge"] })}>{["north", "south", "east", "west"].map((x) => <option key={x}>{x}</option>)}</select>
          <input type="number" step={0.25} className={num} value={d.at} onChange={(e) => setDoor(i, { at: Number(e.target.value) })} aria-label="offset" />
          <input type="number" step={0.1} className={num} value={d.width} onChange={(e) => setDoor(i, { width: Number(e.target.value) })} aria-label="width" />
          <button className="text-subtle hover:text-danger" aria-label="Remove door" onClick={() => setR({ ...r, doors: doors.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></button>
        </div>
      ))}
      <button className="mt-1 text-[11px] text-accent" onClick={() => setR({ ...r, doors: [...doors, { edge: "south", at: 0, width: 1.1 }] })}>+ door</button>
      <div className="mt-2 flex gap-1.5">
        <button className="flex-1 rounded-md bg-primary/80 py-1 font-medium text-white hover:bg-primary" onClick={() => onSave({ name: r.name, x: r.x, z: r.z, width: r.width, depth: r.depth, floorMaterial: r.floorMaterial, wallMaterial: r.wallMaterial, doors })}>Save room</button>
        <button className="rounded-md border border-danger/40 px-2 text-danger hover:bg-danger/10" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}
