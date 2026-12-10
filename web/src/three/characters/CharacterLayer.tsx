"use client";

/**
 * Resolves every employee's current target from backend state and renders their character on the
 * active floor. Targets come from EmployeeState.position ({objectId, point, activity}) which the
 * worker reserves (real task → workstation; idle → daily-life simulation, `simulated: true`).
 *
 * Floor changes are walked, not teleported: a character whose target leaves this floor walks to the
 * elevator (or out of the L1 entrance when going home) before it is removed, and characters coming
 * back from home enter through the entrance. Employees on the same break nearby chat with each other.
 */
import { Suspense, use, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import type { Employee, Floor, FurnitureAsset, InteractionPoint, OfficeLayout, OfficeObject } from "@/types/api";
import { Character, type CharacterTarget } from "./Character";
import { getEmployeeTemplate } from "./manifest";
import { buildNavGrid, cellOf, type NavGrid, type Vec2 } from "../systems/navigation";
import { counterApplianceAnchors, deskAnchors } from "./anchors";
import { dayNumber, loadOutfitTexture, outfitFor } from "./outfits";
import { entrancePoint, entryPoint, exitPoint, socialPairs, type Social } from "./behaviour";
import { issueMove } from "./commands";
import { useSelectionBox } from "@/stores/selection-box";
import { useCharacters, type CharacterOverride } from "@/stores/characters";
import { useUI } from "@/stores/ui";
import { api } from "@/lib/api";
import { ModelBoundary } from "../ModelBoundary";

/** Per-employee occupancy cell (dynamic obstacles) and last floor (elevator arrivals). Module state on purpose: it outlives remounts. */
const cells = new Map<string, number>();
const lastFloor = new Map<string, string>();
/** Departure (by destination key) a character already finished walking out for. */
const departed = new Map<string, string>();
/** Last known floor-local position per employee (click-to-move path start). */
export const positions = new Map<string, Vec2>();

/** Real work activity → clip. Idle/simulated activities → clip. Nothing here invents work. */
function clipFor(e: Employee, activity: string): { clip: string; seated: boolean } {
  const s = e.state?.status;
  if (s === "WORKING") {
    if (activity === "reading") return { clip: "reading", seated: true };
    if (activity === "writing") return { clip: "writing", seated: true };
    if (activity === "meeting") return { clip: "meeting", seated: true };
    if (activity === "computer") return { clip: "mouse", seated: true };
    return { clip: "typing", seated: true };
  }
  if (s === "WAITING_INPUT" || s === "WAITING_APPROVAL") return { clip: "waiting", seated: false };
  switch (activity) {
    case "coffee": return { clip: "drinking", seated: false };
    case "lunch": return { clip: "eating", seated: true };
    case "pray": return { clip: "praying", seated: false };
    case "meeting": return { clip: "meeting", seated: true };
    case "billiards": return { clip: "billiards", seated: false };
    case "rest": return { clip: "resting", seated: true };
    default: return { clip: "sit_idle", seated: true };
  }
}

const rot = (o: OfficeObject, p: { x: number; z: number }): Vec2 => {
  const c = Math.cos(o.rotationY), s = Math.sin(o.rotationY);
  return [o.x + p.x * c + p.z * s, o.z - p.x * s + p.z * c];
};

function resolve(e: Employee, layout: OfficeLayout, assets: Map<string, FurnitureAsset>, override?: CharacterOverride, gridFor?: (floorId: string) => NavGrid | null) {
  const st = e.state;
  // CEO direction to a free spot (drag release / click-to-move)
  if (override?.kind === "spot") {
    const floor = layout.floors.find((f) => f.id === override.floorId);
    if (floor) {
      const waiting = st?.status === "WAITING_INPUT" || st?.status === "WAITING_APPROVAL";
      return { floor, target: { pos: override.pos, facing: override.facing, seated: false, clip: waiting ? "waiting" : "idle", label: override.label, simulated: false, directed: true, key: `spot:${override.pos[0].toFixed(2)}:${override.pos[1].toFixed(2)}` } };
    }
  }
  const pos = (override?.kind === "object" ? override : (st?.position ?? {})) as { objectId?: string; point?: number; activity?: string };
  const activity = pos.activity ?? st?.activity ?? "desk";
  if (!override && (activity === "away" || st?.status === "OFFLINE")) return null;
  const objectId = pos.objectId ?? e.workstationId;
  for (const f of layout.floors) {
    const o = f.objects.find((x) => x.id === objectId);
    if (!o) continue;
    const a = assets.get(o.assetId);
    // a directed break/meeting/prayer uses the activity's own animation even while real work runs in the background
    const { clip, seated } = override && activity !== "desk" ? clipFor({ ...e, state: e.state ? { ...e.state, status: "IDLE" } : e.state }, activity) : clipFor(e, activity);
    let point: InteractionPoint | undefined;
    let host = o;
    const label0 = override ? override.label : (st?.activityLabel ?? null);
    const key0 = `${override ? "ceo:" : ""}${o.id}:${pos.point ?? 0}`;
    if (a?.category === "desks" && a.interactionPoints.some((p) => p.kind === "work")) {
      // workstation: sit at the desk's seat anchor (within keyboard reach), hands IK onto keyboard/mouse
      const comp = f.objects.find((c) => assets.get(c.assetId)?.category === "computers" && c.y > 0.3 && Math.abs(c.x - o.x) < a.width / 2 + 0.05 && Math.abs(c.z - o.z) < a.depth / 2 + 0.05);
      const chair = f.objects.filter((c) => assets.get(c.assetId)?.category === "chairs" && Math.hypot(c.x - o.x, c.z - o.z) < 1.6).sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z))[0] ?? null;
      const anchors = deskAnchors(o, a, comp ? { o: comp, a: assets.get(comp.assetId)! } : null, chair);
      const real = st?.status === "WORKING";
      return { floor: f, target: { pos: anchors.seat, facing: anchors.facing, seated: true, clip: real ? clip : "typing", routine: "work" as const, anchors, label: label0, simulated: !override && Boolean(st?.simulated), directed: Boolean(override), key: `${key0}:work` } };
    }
    if (activity === "coffee" && /coffee/.test(o.assetId) && a) {
      // coffee machine on a counter: stand within reach of the counter edge (stools avoided), then the coffee routine
      const counter = f.objects.find((c) => c !== o && Math.abs(c.x - o.x) < (assets.get(c.assetId)?.width ?? 0) / 2 + 0.05 && Math.abs(c.z - o.z) < (assets.get(c.assetId)?.depth ?? 0) / 2 + 0.05 && (assets.get(c.assetId)?.height ?? 0) > 0.6 && c.y < 0.3) ?? null;
      const anchors = counterApplianceAnchors(o, a, counter, counter ? (assets.get(counter.assetId) ?? null) : null, gridFor?.(f.id) ?? null);
      return { floor: f, target: { pos: anchors.stand, facing: anchors.facing, seated: false, clip: "idle", routine: "coffee" as const, anchors, label: label0, simulated: !override && Boolean(st?.simulated), directed: Boolean(override), key: `${key0}:coffee` } };
    }
    if (a?.category === "desks") {
      // workstation: sit on the nearest chair to the desk
      const chairs = f.objects.filter((c) => assets.get(c.assetId)?.category === "chairs" && (assets.get(c.assetId)?.seats?.length ?? 0) > 0);
      const chair = chairs.sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z))[0];
      if (chair && Math.hypot(chair.x - o.x, chair.z - o.z) < 1.6) {
        host = chair;
        point = assets.get(chair.assetId)!.seats[0];
      } else point = a.interactionPoints.find((p) => p.kind === "work");
    } else {
      const list = seated ? a?.seats : a?.interactionPoints;
      point = list?.[pos.point ?? 0] ?? list?.[0];
    }
    const p = point ?? { kind: "x", x: 0, y: 0, z: 0, facing: 0 };
    const label = override ? override.label : (st?.activityLabel ?? null);
    return { floor: f, target: { pos: rot(host, p), facing: host.rotationY + p.facing, seated: seated && Boolean(point), clip: seated && !point ? "idle" : clip, label, simulated: !override && Boolean(st?.simulated), directed: Boolean(override), key: `${override ? "ceo:" : ""}${host.id}:${pos.point ?? 0}:${clip}` } };
  }
  return null;
}

export function CharacterLayer(props: { layout: OfficeLayout; floor: Floor; assets: Map<string, FurnitureAsset>; employees: Employee[]; outlines: boolean; selectedId: string | null; onSelect: (id: string) => void; /** diagnostics: max characters on this floor */ limit?: number | null }) {
  return (
    <ModelBoundary label="characters" resetKey={props.floor.id}>
      <Suspense fallback={null}>
        <Layer {...props} />
      </Suspense>
    </ModelBoundary>
  );
}

function Layer({ layout, floor, assets, employees, outlines, selectedId, onSelect, limit }: Parameters<typeof CharacterLayer>[0]) {
  const timezone = useUI((st) => st.timezone);
  const today = dayNumber(new Date(), timezone ?? undefined);
  const grid = useMemo(() => buildNavGrid(floor, assets), [floor, assets]);
  const overrides = useCharacters((s) => s.overrides);
  const queues = useCharacters((s) => s.queues);
  const held = useCharacters((s) => s.held);
  const selection = useCharacters((s) => s.selection);
  const moveMode = useCharacters((s) => s.moveMode);
  const marker = useCharacters((s) => s.marker);
  const camera = useUI((s) => s.camera);
  const openDock = useUI((s) => s.openDock);
  const selectEmployee = useUI((s) => s.selectEmployee);
  const box = useRef<{ x: number; y: number } | null>(null);
  const [, bumpDepartures] = useState(0);

  const showMarker = (pos: Vec2, valid: boolean) => {
    const m = { floorId: floor.id, pos, valid };
    useCharacters.getState().setMarker(m);
    window.setTimeout(() => {
      if (useCharacters.getState().marker === m) useCharacters.getState().setMarker(null);
    }, 2200);
  };
  const selected = (): string[] => {
    const set = new Set(useCharacters.getState().selection);
    if (selectedId) set.add(selectedId);
    return [...set];
  };
  /** Move the current selection to a floor-local point (v3 §22–24). */
  const moveSelectionTo = (want: Vec2, append: boolean) => {
    const ids = selected().filter((id) => resolvedIds.has(id));
    if (!ids.length) return false;
    const ok = issueMove(ids, floor.id, grid, want, (id) => positions.get(id), append);
    showMarker(want, ok);
    return ok;
  };

  const elevator = useMemo(() => {
    const o = floor.objects.find((x) => x.assetId === "elevator");
    if (!o) return null;
    const p = assets.get("elevator")?.interactionPoints[0];
    return p ? rot(o, p) : ([o.x, o.z + 0.9] as Vec2);
  }, [floor, assets]);
  const isGround = floor.level === Math.min(...layout.floors.map((f) => f.level));
  const entrance = useMemo(() => (isGround ? entrancePoint(floor) : null), [floor, isGround]);

  let shown = 0;
  const resolved = employees.map((e) => {
    let o = overrides[e.id];
    // H: hold position — stay where the character stands until released (§25)
    const here = positions.get(e.id);
    if (!o && held[e.id] && here) o = { kind: "spot", floorId: floor.id, pos: here, facing: 0, label: "Holding position" };
    const r = resolve(e, layout, assets, o, (fid) => (fid === floor.id ? grid : null));
    // diagnostics limit: count only characters that would render on this floor
    if (r && r.floor.id === floor.id && limit != null && shown++ >= limit) return { e, r: null, limited: true };
    return { e, r, limited: false };
  });
  const resolvedIds = new Set(resolved.filter(({ r }) => r?.floor.id === floor.id).map(({ e }) => e.id));
  // shared breaks: nearby employees on the same kind of break talk to each other (not during real work)
  const chats = socialPairs(resolved.flatMap(({ e, r }): Social[] => {
    if (!r || r.floor.id !== floor.id || e.state?.status === "WORKING" || r.target.directed) return [];
    const kind = r.target.routine === "coffee" ? "coffee" : r.target.clip === "resting" ? "rest" : null;
    return kind ? [{ id: e.id, pos: r.target.pos, kind }] : [];
  }));
  const multi = new Set(selection);

  // path preview for selected characters with CEO destinations on this floor
  const previews = resolved.flatMap(({ e, r }) => {
    if (!r || r.floor.id !== floor.id || !(multi.has(e.id) || selectedId === e.id) || !overrides[e.id]) return [];
    const pts: Vec2[] = [positions.get(e.id) ?? r.target.pos, r.target.pos, ...(queues[e.id] ?? []).flatMap((q) => (q.kind === "spot" && q.floorId === floor.id ? [q.pos] : []))];
    return pts.length > 1 ? [{ id: e.id, pts }] : [];
  });

  return (
    <>
      {/* ground plane: left-click = move target (M) / clear selection; right-click = direct move; Ctrl+drag = box select */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
        onPointerDown={(ev) => {
          if (ev.button === 0 && (ev.ctrlKey || ev.metaKey)) {
            ev.stopPropagation();
            box.current = { x: ev.nativeEvent.clientX, y: ev.nativeEvent.clientY };
            useCharacters.setState({ pressing: true });
            useSelectionBox.getState().set({ x0: box.current.x, y0: box.current.y, x1: box.current.x, y1: box.current.y });
            (ev.target as unknown as Element).setPointerCapture?.(ev.pointerId);
          }
        }}
        onPointerMove={(ev) => {
          if (box.current) useSelectionBox.getState().set({ x0: box.current.x, y0: box.current.y, x1: ev.nativeEvent.clientX, y1: ev.nativeEvent.clientY });
        }}
        onPointerUp={(ev) => {
          const start = box.current;
          if (!start) return;
          box.current = null;
          useCharacters.setState({ pressing: false });
          useSelectionBox.getState().set(null);
          (ev.target as unknown as Element).releasePointerCapture?.(ev.pointerId);
          const x0 = Math.min(start.x, ev.nativeEvent.clientX), x1 = Math.max(start.x, ev.nativeEvent.clientX);
          const y0 = Math.min(start.y, ev.nativeEvent.clientY), y1 = Math.max(start.y, ev.nativeEvent.clientY);
          if (x1 - x0 < 6 && y1 - y0 < 6) return; // a Ctrl+click on the floor, not a box
          const rect = (ev.nativeEvent.target as HTMLElement).getBoundingClientRect();
          const picked: string[] = [];
          ev.object.parent?.traverse((o) => {
            const id = o.userData?.employeeId as string | undefined;
            if (!id) return;
            const v = o.getWorldPosition(new THREE.Vector3());
            v.y += 0.9;
            v.project(ev.camera);
            const sx = rect.left + ((v.x + 1) / 2) * rect.width, sy = rect.top + ((1 - v.y) / 2) * rect.height;
            if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) picked.push(id);
          });
          useCharacters.getState().setSelection(picked);
          selectEmployee(picked[0] ?? null);
        }}
        onClick={(ev) => {
          if (ev.ctrlKey || ev.metaKey) return;
          ev.stopPropagation();
          const local = ev.object.parent!.worldToLocal(ev.point.clone());
          if (useCharacters.getState().moveMode) {
            if (moveSelectionTo([local.x, local.z], ev.shiftKey)) useCharacters.getState().setMoveMode(null);
            return;
          }
          // empty ground: clear selection
          useCharacters.getState().setSelection([]);
          selectEmployee(null);
        }}
        onContextMenu={(ev) => {
          if (!selected().length) return;
          ev.stopPropagation();
          ev.nativeEvent.preventDefault();
          const local = ev.object.parent!.worldToLocal(ev.point.clone());
          moveSelectionTo([local.x, local.z], ev.shiftKey);
        }}
        onPointerOver={() => {
          if (moveMode) document.body.style.cursor = "crosshair";
        }}
        onPointerOut={() => {
          if (moveMode) document.body.style.cursor = "";
        }}
      >
        <planeGeometry args={[floor.width, floor.depth]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {previews.map(({ id, pts }) => (
        <group key={`path-${id}`}>
          <Line points={pts.map((p) => [p[0], 0.04, p[1]] as [number, number, number])} color="#22C55E" lineWidth={2} dashed dashSize={0.25} gapSize={0.15} transparent opacity={0.85} />
          {pts.slice(1).map((p, i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[p[0], 0.035, p[1]]}>
              <ringGeometry args={[0.12, 0.2, 24]} />
              <meshBasicMaterial color="#22C55E" transparent opacity={i === 0 ? 0.9 : 0.55} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {marker && marker.floorId === floor.id && (
        <group position={[marker.pos[0], 0.03, marker.pos[1]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.18, 0.3, 32]} />
            <meshBasicMaterial color={marker.valid ? "#22C55E" : "#EF4444"} transparent opacity={0.9} toneMapped={false} />
          </mesh>
          {!marker.valid && (
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
              <planeGeometry args={[0.5, 0.06]} />
              <meshBasicMaterial color="#EF4444" toneMapped={false} />
            </mesh>
          )}
        </group>
      )}
      {resolved.map(({ e, r, limited }) => {
        if (limited) return null;
        let departure: CharacterTarget | null = null;
        if (!r || r.floor.id !== floor.id) {
          // leaving this floor: walk to the elevator (or out of the entrance when going home), then disappear
          const dest = r ? r.floor.id : "away";
          const exit = exitPoint(!r, isGround, entrance, elevator);
          const wasHere = lastFloor.get(e.id) === floor.id && positions.has(e.id);
          if (!wasHere || !exit || departed.get(e.id) === dest) {
            // remember where they are: off-duty ("away") employees later arrive via the elevator/lobby, never by teleport
            lastFloor.set(e.id, dest);
            return null;
          }
          const goingTo = r ? `Going to ${r.floor.name}` : "Heading home";
          departure = { key: `depart:${dest}`, pos: exit, facing: Math.PI, seated: false, clip: "idle", label: goingTo, simulated: !overrides[e.id] && Boolean(e.state?.simulated), directed: Boolean(overrides[e.id]), departing: true, arriveFrom: null };
        } else {
          departed.delete(e.id);
        }
        const prev = lastFloor.get(e.id);
        if (!departure) lastFloor.set(e.id, floor.id);
        const role = use(getEmployeeTemplate(e.modelUrl, e.role.key));
        const todays = outfitFor(e.id, role.outfits, today);
        const outfit = todays ? use(loadOutfitTexture(todays.url)) : null;
        const arriving = !departure && prev && prev !== floor.id;
        const others = new Set<number>();
        for (const [id, c] of cells) if (id !== e.id) for (const d of [0, 1, -1, grid.cols, -grid.cols]) others.add(c + d);
        const target: CharacterTarget = departure ?? { ...r!.target, arriveFrom: arriving ? entryPoint(prev === "away", isGround, entrance, elevator) : null, chat: chats.get(e.id) ?? null };
        // a company command (server) owns this destination: re-navigate per command and report arrival
        const commandId = !overrides[e.id] ? (e.state?.position as { commandId?: string } | null)?.commandId : undefined;
        if (commandId && !departure) {
          target.commandId = commandId;
          target.key = `${target.key}:cmd:${commandId}`;
        }
        return (
          <Character
            key={e.id}
            template={role.template}
            employee={e}
            palette={role.palette}
            outfit={outfit}
            height={role.height}
            target={target}
            grid={grid}
            others={others}
            outlines={outlines}
            selected={selectedId === e.id || multi.has(e.id)}
            primary={selectedId === e.id}
            onSelect={(additive) => {
              if (additive) {
                useCharacters.getState().toggleSelection(e.id);
                if (!selectedId) selectEmployee(e.id);
              } else {
                useCharacters.getState().setSelection([]);
                onSelect(e.id);
              }
            }}
            onCell={(id, c, p) => {
              cells.set(id, c);
              positions.set(id, p);
            }}
            onDrop={(id, p, facing) => useCharacters.getState().command(id, { kind: "spot", floorId: floor.id, pos: p, facing, label: "Moved by CEO" })}
            onFocus={(p) => camera("focus", [p[0], 0, p[1]], 140)}
            onDeparted={(id) => {
              departed.set(id, (r ? r.floor.id : "away"));
              lastFloor.set(id, r ? r.floor.id : "away");
              positions.delete(id);
              cells.delete(id);
              bumpDepartures((n) => n + 1);
            }}
            onArrive={(id) => {
              useCharacters.getState().arrived(id);
              if (commandId) reportArrival(commandId, id);
            }}
            actions={{
              chat: () => (selectEmployee(e.id), openDock("ai")),
              move: () => useCharacters.getState().setMoveMode(e.id),
              assign: () => (selectEmployee(e.id), openDock("ai")),
              more: (x, y) => useCharacters.getState().openMenu({ employeeId: e.id, x, y }),
            }}
          />
        );
      })}
    </>
  );
}

/** Report a command arrival once per (command, employee) from this client; the server is idempotent too. */
const reported = new Set<string>();
function reportArrival(commandId: string, employeeId: string) {
  const k = `${commandId}:${employeeId}`;
  if (reported.has(k)) return;
  reported.add(k);
  void api(`/commands/${commandId}/arrived`, { method: "POST", body: { employeeId } }).catch(() => reported.delete(k));
}

export { cellOf };
