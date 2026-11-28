"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { qk } from "@/services/queries";
import { useBuildHistory } from "@/stores/build-history";
import type { Room } from "@/types/api";

export type RoomPatch = Partial<Pick<Room, "name" | "kind" | "x" | "z" | "width" | "depth" | "floorMaterial" | "wallMaterial" | "doors">>;

/** Room edits recorded in the same undo/redo history as furniture edits. */
export function useRoomActions(officeId: string | undefined) {
  const qc = useQueryClient();
  const push = useBuildHistory((s) => s.push);
  const refresh = useCallback(() => (officeId ? qc.invalidateQueries({ queryKey: qk.layout(officeId) }) : Promise.resolve()), [qc, officeId]);
  const patch = useCallback((id: string, body: RoomPatch) => api(`/offices/${officeId}/rooms/${id}`, { method: "PATCH", body }), [officeId]);

  const update = useCallback(
    async (room: Room, body: RoomPatch) => {
      const before = Object.fromEntries(Object.keys(body).map((k) => [k, room[k as keyof Room]])) as RoomPatch;
      await patch(room.id, body);
      await refresh();
      push({ label: `Edit ${room.name}`, undo: async () => { await patch(room.id, before); await refresh(); }, redo: async () => { await patch(room.id, body); await refresh(); } });
    },
    [patch, refresh, push],
  );

  const create = useCallback(
    async (floorId: string, body: Required<Pick<Room, "name" | "kind" | "x" | "z" | "width" | "depth">> & RoomPatch) => {
      const ref = { id: (await api<{ room: Room }>(`/offices/${officeId}/floors/${floorId}/rooms`, { method: "POST", body })).room.id };
      await refresh();
      push({
        label: `Create ${body.name}`,
        undo: async () => { await api(`/offices/${officeId}/rooms/${ref.id}`, { method: "DELETE" }); await refresh(); },
        redo: async () => { ref.id = (await api<{ room: Room }>(`/offices/${officeId}/floors/${floorId}/rooms`, { method: "POST", body })).room.id; await refresh(); },
      });
    },
    [officeId, refresh, push],
  );

  const remove = useCallback(
    async (room: Room, floorId: string) => {
      await api(`/offices/${officeId}/rooms/${room.id}`, { method: "DELETE" });
      await refresh();
      const body = { name: room.name, kind: room.kind, x: room.x, z: room.z, width: room.width, depth: room.depth, floorMaterial: room.floorMaterial, wallMaterial: room.wallMaterial, doors: room.doors ?? [] };
      const ref = { id: room.id };
      push({
        label: `Delete ${room.name}`,
        undo: async () => { ref.id = (await api<{ room: Room }>(`/offices/${officeId}/floors/${floorId}/rooms`, { method: "POST", body })).room.id; await refresh(); },
        redo: async () => { await api(`/offices/${officeId}/rooms/${ref.id}`, { method: "DELETE" }); await refresh(); },
      });
    },
    [officeId, refresh, push],
  );
  return { update, create, remove };
}
