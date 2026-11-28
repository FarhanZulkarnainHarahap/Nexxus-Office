"use client";

import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { SOCKET_URL } from "@/lib/env";
import { refreshSession } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { useChatStreams } from "@/stores/chat";
import { qk } from "@/services/queries";
import type { ActivityItem, Employee, EmployeeState, Message } from "@/types/api";

type Envelope<T> = { id: string; at: string; data: T };
export type RealtimeStatus = "connecting" | "live" | "offline";

/**
 * Single Socket.IO connection that keeps TanStack Query caches in sync with backend events.
 * The database stays the source of truth: on (re)connect everything is refetched.
 */
export function useRealtime(): RealtimeStatus {
  const token = useAuth((s) => s.accessToken);
  const qc = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>("connecting");

  useEffect(() => {
    if (!token) return;
    const seen = new Set<string>();
    const fresh = (id: string) => {
      if (seen.has(id)) return false;
      seen.add(id);
      if (seen.size > 500) seen.delete(seen.values().next().value as string);
      return true;
    };

    const socket: Socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"], reconnectionDelayMax: 10_000 });

    const on = <T,>(event: string, fn: (data: T) => void) =>
      socket.on(event, (env: Envelope<T>) => {
        if (fresh(env.id)) fn(env.data);
      });

    socket.on("connect", () => {
      setStatus("live");
      // Resynchronise state after any (re)connection.
      void qc.invalidateQueries();
    });
    socket.on("disconnect", () => setStatus("offline"));
    socket.on("connect_error", async (err) => {
      setStatus("offline");
      if (err.message === "unauthorized") {
        socket.disconnect();
        await refreshSession(); // new token → effect re-runs with a fresh socket
      }
    });

    on<EmployeeState>("employee:status", (state) => {
      qc.setQueryData<Employee[]>(qk.employees, (list) => list?.map((e) => (e.id === state.employeeId ? { ...e, state } : e)));
      void qc.invalidateQueries({ queryKey: qk.employees });
    });
    on<ActivityItem>("activity:created", (item) => {
      qc.setQueryData<ActivityItem[]>(qk.activity, (list) => (list ? [item, ...list.filter((a) => a.id !== item.id)].slice(0, 50) : [item]));
    });
    for (const e of ["task:updated", "task:created", "task:completed", "task:failed", "task:approval-required"]) {
      on(e, () => {
        void qc.invalidateQueries({ queryKey: ["tasks"] });
        void qc.invalidateQueries({ queryKey: qk.projects });
      });
    }
    on("project:updated", () => void qc.invalidateQueries({ queryKey: qk.projects }));
    on<{ officeId: string }>("office:layout-updated", (d) => void qc.invalidateQueries({ queryKey: qk.layout(d.officeId) }));
    on("notification:created", () => void qc.invalidateQueries({ queryKey: qk.notifications }));
    on("company:schedule-updated", () => {
      void qc.invalidateQueries({ queryKey: ["company"] });
      void qc.invalidateQueries({ queryKey: ["world-clock"] });
      void qc.invalidateQueries({ queryKey: qk.employees });
      void qc.invalidateQueries({ queryKey: ["attendance"] });
      void qc.invalidateQueries({ queryKey: ["schedule-history"] });
    });
    on("command:updated", () => void qc.invalidateQueries({ queryKey: ["commands"] }));
    on<{ groupId: string }>("group:message", (m) => {
      void qc.invalidateQueries({ queryKey: ["group-messages", m.groupId] });
      void qc.invalidateQueries({ queryKey: ["groups"] });
    });
    on<{ conversationId: string; streamId: string; delta: string }>("chat:stream", (d) => useChatStreams.getState().append(d.streamId, d.conversationId, d.delta));
    on<Message & { streamId?: string }>("chat:message", (m) => {
      if (m.streamId) useChatStreams.getState().finish(m.streamId);
      qc.setQueryData<Message[]>(qk.messages(m.conversationId), (list) => (list ? [...list.filter((x) => x.id !== m.id), m] : [m]));
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token, qc]);

  return token ? status : "offline";
}
