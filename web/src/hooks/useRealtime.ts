"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { SOCKET_URL } from "@/lib/env";
import { api, refreshSession } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import { useChatStreams } from "@/stores/chat";
import { markProgress, useAgentSignals } from "@/stores/agent-signals";
import { qk } from "@/services/queries";
import type { ActivityItem, Employee, EmployeeState, ExecutionEvent, Message } from "@/types/api";
import { ExecutionSequence } from "@/lib/execution-sequence";

type Envelope<T> = { id: string; at: string; data: T };
export type RealtimeStatus = "connecting" | "live" | "offline";

/**
 * Single Socket.IO connection that keeps TanStack Query caches in sync with backend events.
 * The database stays the source of truth: on (re)connect everything is refetched.
 */
export function useRealtime(): RealtimeStatus {
  const token = useAuth((s) => s.accessToken);
  const companyId = useAuth((s) => s.user?.companyId);
  const qc = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  const lastExecutionSequence = useRef(0);

  useEffect(() => {
    if (!token) return;
    const seen = new Set<string>();
    const fresh = (id: string) => {
      if (seen.has(id)) return false;
      seen.add(id);
      if (seen.size > 500) seen.delete(seen.values().next().value as string);
      return true;
    };

    const storageKey = `nexxus:execution-sequence:${companyId ?? "unknown"}`;
    lastExecutionSequence.current = Number(window.localStorage.getItem(storageKey) ?? 0) || 0;
    const socket: Socket = io(SOCKET_URL, { auth: { token, lastExecutionSequence: lastExecutionSequence.current }, transports: ["websocket"], reconnectionDelayMax: 10_000 });

    const on = <T,>(event: string, fn: (data: T) => void) =>
      socket.on(event, (env: Envelope<T>) => {
        if (fresh(env.id)) fn(env.data);
      });

    socket.on("connect", () => {
      setStatus("live");
      // Resynchronise state after any (re)connection.
      void qc.invalidateQueries();
    });
    const applyExecution = (event: ExecutionEvent) => {
      lastExecutionSequence.current = event.sequence;
      window.localStorage.setItem(storageKey, String(event.sequence));
      socket.auth = { token, lastExecutionSequence: event.sequence };
      // Activity, tasks and employee state remain database-backed. This event tells the UI exactly
      // when those caches require refresh, including events replayed after an offline period.
      void qc.invalidateQueries({ queryKey: qk.activity });
      if (event.taskId || event.employeeId) {
        void qc.invalidateQueries({ queryKey: ["tasks"] });
        void qc.invalidateQueries({ queryKey: qk.employees });
      }
    };
    const ordered = new ExecutionSequence(lastExecutionSequence.current, applyExecution);
    let replaying: Promise<void> | null = null;

    // HTTP closes any race between connection and replay, and paginates beyond Socket.IO's 200-event cap.
    const replay = async () => {
      let after = ordered.last;
      for (;;) {
        const result = await api<{ items: ExecutionEvent[]; nextAfter: number; oldestAvailableSequence: number | null }>(`/events/replay?after=${after}&limit=200`);
        ordered.advanceRetentionFloor(result.oldestAvailableSequence);
        for (const event of result.items) ordered.add(event);
        if (!result.items.length || result.nextAfter <= after) break;
        after = result.nextAfter;
      }
    };
    const catchUp = () => replaying ??= replay().catch(() => undefined).finally(() => { replaying = null; });
    socket.on("agent:execution", (event: ExecutionEvent) => { ordered.add(event); if (ordered.hasGap()) void catchUp(); });
    void catchUp();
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
      on<{ employeeId?: string; error?: string }>(e, (d) => {
        void qc.invalidateQueries({ queryKey: ["tasks"] });
        void qc.invalidateQueries({ queryKey: qk.projects });
        // real outcome → short badge on the employee's character (Phase 7 agent-state sync)
        if (d?.employeeId && e === "task:completed") useAgentSignals.getState().report(d.employeeId, "done");
        if (d?.employeeId && e === "task:failed") useAgentSignals.getState().report(d.employeeId, "failed", d.error);
      });
    }
    on<{ employeeId?: string }>("task:started", (d) => d?.employeeId && useAgentSignals.getState().clear(d.employeeId));
    on<{ employeeId?: string }>("task:progress", (d) => d?.employeeId && markProgress(d.employeeId));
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
  }, [token, companyId, qc]);

  return token ? status : "offline";
}
