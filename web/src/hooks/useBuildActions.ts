"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { qk } from "@/services/queries";
import { useBuildHistory } from "@/stores/build-history";
import type { OfficeObject } from "@/types/api";

type Placement = Pick<OfficeObject, "floorId" | "roomId" | "assetId" | "x" | "y" | "z" | "rotationY"> & { scale?: number; materials?: Record<string, string> };
type Patch = Partial<Pick<OfficeObject, "x" | "y" | "z" | "rotationY" | "roomId" | "scale" | "materials">>;

/** Re-created objects get new ids; history entries resolve the latest id through this chain. */
const remap = new Map<string, string>();
const current = (id: string) => {
  let x = id;
  while (remap.has(x)) x = remap.get(x)!;
  return x;
};

const snapshot = (o: OfficeObject): Placement => ({ floorId: o.floorId, roomId: o.roomId, assetId: o.assetId, x: o.x, y: o.y, z: o.z, rotationY: o.rotationY, scale: o.scale, materials: o.materials });

/**
 * All Build Mode mutations go through here so each one is recorded with its inverse.
 * Deleted objects are re-created on undo (new id); the op keeps a mutable reference so
 * later redo/undo steps target the current id.
 */
export function useBuildActions(officeId: string | undefined) {
  const qc = useQueryClient();
  const push = useBuildHistory((s) => s.push);
  const refresh = useCallback(() => (officeId ? qc.invalidateQueries({ queryKey: qk.layout(officeId) }) : Promise.resolve()), [qc, officeId]);

  const create = useCallback(async (p: Placement) => (await api<OfficeObject>("/office-objects", { method: "POST", body: p })).id, []);
  const patch = useCallback((id: string, body: Patch) => api<OfficeObject>(`/office-objects/${current(id)}`, { method: "PATCH", body }), []);
  const remove = useCallback((id: string) => api(`/office-objects/${current(id)}`, { method: "DELETE" }), []);

  const place = useCallback(
    async (p: Placement, label = "Place object") => {
      const ref = { id: await create(p) };
      await refresh();
      push({
        label,
        undo: async () => {
          await remove(ref.id);
          await refresh();
        },
        redo: async () => {
          const next = await create(p);
          remap.set(current(ref.id), next);
          await refresh();
        },
      });
    },
    [create, remove, refresh, push],
  );

  const update = useCallback(
    async (obj: OfficeObject, body: Patch, label = "Edit object") => {
      const before: Patch = Object.fromEntries(Object.keys(body).map((k) => [k, obj[k as keyof Patch]]));
      const ref = { id: obj.id };
      await patch(ref.id, body);
      await refresh();
      push({
        label,
        undo: async () => {
          await patch(ref.id, before);
          await refresh();
        },
        redo: async () => {
          await patch(ref.id, body);
          await refresh();
        },
      });
    },
    [patch, refresh, push],
  );

  const destroy = useCallback(
    async (obj: OfficeObject) => {
      const p = snapshot(obj);
      const ref = { id: obj.id };
      await remove(ref.id);
      await refresh();
      push({
        label: "Delete object",
        undo: async () => {
          const next = await create(p);
          remap.set(current(ref.id), next);
          await refresh();
        },
        redo: async () => {
          await remove(ref.id);
          await refresh();
        },
      });
    },
    [create, remove, refresh, push],
  );

  return { place, update, destroy };
}
