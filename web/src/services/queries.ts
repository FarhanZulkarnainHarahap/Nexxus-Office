"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/stores/auth";
import type {
  ActivityItem,
  Company,
  Conversation,
  Employee,
  FurnitureAsset,
  List,
  Message,
  Notification,
  Office,
  OfficeLayout,
  OfficeObject,
  Project,
  ProviderInfo,
  Task,
  User,
} from "@/types/api";

export const qk = {
  me: ["me"] as const,
  employees: ["employees"] as const,
  projects: ["projects"] as const,
  tasks: (scope: "mine" | "team") => ["tasks", scope] as const,
  activity: ["activity"] as const,
  offices: ["offices"] as const,
  layout: (officeId: string) => ["layout", officeId] as const,
  furniture: ["furniture"] as const,
  notifications: ["notifications"] as const,
  conversations: ["conversations"] as const,
  messages: (id: string) => ["messages", id] as const,
  providers: ["providers"] as const,
};

export const useAuthed = () => useAuth((s) => s.status === "authenticated");
/** Visitor without a login on the home page: read-only public view (3D office + people). */
export const useGuest = () => useAuth((s) => s.status === "anonymous");
/** Authenticated → normal endpoint; guest → read-only /public endpoint (separate cache key). */
const useSource = () => useAuth((s) => (s.status === "authenticated" ? "auth" : s.status === "anonymous" ? "public" : null));

export const useMe = () => useQuery({ queryKey: qk.me, enabled: useAuthed(), queryFn: () => api<{ user: User; company: Company }>("/auth/me") });

export const useEmployees = () => {
  const src = useSource();
  return useQuery({
    queryKey: src === "public" ? ["public", ...qk.employees] : qk.employees,
    enabled: src !== null,
    // guests have no socket: poll the visual state instead
    refetchInterval: src === "public" ? 20_000 : false,
    queryFn: () => api<List<Employee>>(src === "public" ? "/public/employees" : "/employees").then((r) => r.items),
  });
};

export const useProjects = () =>
  useQuery({ queryKey: qk.projects, enabled: useAuthed(), queryFn: () => api<List<Project>>("/projects").then((r) => r.items) });

export const useTasks = (scope: "mine" | "team") =>
  useQuery({ queryKey: qk.tasks(scope), enabled: useAuthed(), queryFn: () => api<List<Task>>(`/tasks?scope=${scope}&limit=30`).then((r) => r.items) });

export const useActivity = () =>
  useQuery({ queryKey: qk.activity, enabled: useAuthed(), queryFn: () => api<List<ActivityItem>>("/activity?limit=30").then((r) => r.items) });

export const useOffices = () => {
  const src = useSource();
  return useQuery({ queryKey: src === "public" ? ["public", ...qk.offices] : qk.offices, enabled: src !== null, queryFn: () => api<List<Office>>(src === "public" ? "/public/office" : "/offices").then((r) => r.items) });
};

export const useLayout = (officeId: string | undefined) => {
  const src = useSource();
  return useQuery({
    queryKey: [...(src === "public" ? ["public"] : []), ...qk.layout(officeId ?? "none")],
    enabled: src !== null && Boolean(officeId),
    queryFn: () => api<OfficeLayout>(src === "public" ? "/public/office/layout" : `/offices/${officeId}/layout`),
    staleTime: 60_000,
  });
};

export const useFurniture = () => {
  const src = useSource();
  return useQuery({ queryKey: src === "public" ? ["public", ...qk.furniture] : qk.furniture, enabled: src !== null, staleTime: 5 * 60_000, queryFn: () => api<List<FurnitureAsset>>(src === "public" ? "/public/furniture" : "/furniture").then((r) => r.items) });
};

export const useNotifications = () =>
  useQuery({ queryKey: qk.notifications, enabled: useAuthed(), queryFn: () => api<List<Notification> & { unread: number }>("/notifications") });

export const useProviders = () =>
  useQuery({ queryKey: qk.providers, enabled: useAuthed(), staleTime: 60_000, queryFn: () => api<List<ProviderInfo>>("/ai/providers").then((r) => r.items) });

export const useConversations = () =>
  useQuery({ queryKey: qk.conversations, enabled: useAuthed(), queryFn: () => api<List<Conversation>>("/conversations").then((r) => r.items) });

export const useMessages = (conversationId: string | undefined) =>
  useQuery({
    queryKey: qk.messages(conversationId ?? "none"),
    enabled: useAuthed() && Boolean(conversationId),
    queryFn: () => api<List<Message>>(`/conversations/${conversationId}/messages`).then((r) => r.items),
  });

// ── Mutations ──

export function useTaskAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "start" | "pause" | "resume" | "cancel" }) => api<Task>(`/tasks/${id}/${action}`, { method: "POST" }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      void qc.invalidateQueries({ queryKey: qk.projects });
    },
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; description?: string; assigneeId: string; kind?: string; fileIds?: string[]; autoStart?: boolean; idempotencyKey?: string }) =>
      api<Task>("/tasks", { method: "POST", body }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useAddFloor(officeId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/offices/${officeId}/floors`, { method: "POST", body: {} }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.offices });
      if (officeId) void qc.invalidateQueries({ queryKey: qk.layout(officeId) });
    },
  });
}

export function usePlaceObject(officeId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Omit<OfficeObject, "id" | "meta" | "materials" | "scale"> & { scale?: number }) => api<OfficeObject>("/office-objects", { method: "POST", body }),
    onSettled: () => officeId && void qc.invalidateQueries({ queryKey: qk.layout(officeId) }),
  });
}

export function useUpdateObject(officeId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<OfficeObject> & { id: string }) => api<OfficeObject>(`/office-objects/${id}`, { method: "PATCH", body }),
    onSettled: () => officeId && void qc.invalidateQueries({ queryKey: qk.layout(officeId) }),
  });
}

export function useDeleteObject(officeId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/office-objects/${id}`, { method: "DELETE" }),
    onSettled: () => officeId && void qc.invalidateQueries({ queryKey: qk.layout(officeId) }),
  });
}

// ── Management pages ──

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export const useEmployee = (id: string | undefined) =>
  useQuery({ queryKey: ["employee", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<Employee & { instructions: string; model: string | null; personality: string; isActive: boolean }>(`/employees/${id}`) });

export const useEmployeeTasks = (id: string | undefined) =>
  useQuery({ queryKey: ["employee", id, "tasks"], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<Task>>(`/employees/${id}/tasks`).then((r) => r.items) });

export const useEmployeeMemory = (id: string | undefined) =>
  useQuery({ queryKey: ["employee", id, "memory"], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<{ id: string; kind: string; content: string; createdAt: string }>>(`/employees/${id}/memory`).then((r) => r.items) });

export const useProject = (id: string | undefined) => useQuery({ queryKey: ["project", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<Project>(`/projects/${id}`) });
export const useProjectTasks = (id: string | undefined) =>
  useQuery({ queryKey: ["project", id, "tasks"], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<Task & { parentId?: string | null }>>(`/projects/${id}/tasks`).then((r) => r.items) });

export type TaskFilters = { status?: string; assigneeId?: string; projectId?: string; q?: string; page?: number; pageSize?: number };
export const useTaskList = (f: TaskFilters) =>
  useQuery({
    queryKey: ["tasks", "list", f],
    enabled: useAuthed(),
    queryFn: () => {
      const p = new URLSearchParams(Object.entries({ ...f, page: String(f.page ?? 1), pageSize: String(f.pageSize ?? 20) }).filter(([, v]) => v != null && v !== "") as [string, string][]);
      return api<Paged<Task>>(`/tasks/search?${p}`);
    },
  });

export const useTask = (id: string | undefined) => useQuery({ queryKey: ["tasks", "one", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<Task & { input: unknown; result: { questions?: string[]; summary?: string } | null; parentId: string | null; scheduledFor: string | null }>(`/tasks/${id}`) });
export const useTaskInteractions = (id: string | undefined) => useQuery({ queryKey: ["tasks", "interactions", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<import("@/types/api").InteractionRequest>>(`/tasks/${id}/interactions`).then(r => r.items) });
export const useTaskLogs = (id: string | undefined) => useQuery({ queryKey: ["tasks", "logs", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<{ id: string; level: string; message: string; createdAt: string }>>(`/tasks/${id}/logs`).then((r) => r.items) });
export const useTaskFiles = (id: string | undefined) => useQuery({ queryKey: ["tasks", "files", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<FileItem>>(`/tasks/${id}/deliverables`).then((r) => r.items) });
export const useSubtasks = (id: string | undefined) => useQuery({ queryKey: ["tasks", "subtasks", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<Task & { dependsOn: { dependsOnId: string }[] }>>(`/tasks/${id}/subtasks`).then((r) => r.items) });
export const useCommunications = (id: string | undefined) =>
  useQuery({ queryKey: ["tasks", "comms", id], enabled: useAuthed() && Boolean(id), queryFn: () => api<List<{ id: string; kind: string; content: string; createdAt: string; from: { name: string; accentColor: string }; to: { name: string; accentColor: string } }>>(`/tasks/${id}/communications`).then((r) => r.items) });

export type FileItem = { id: string; name: string; mimeType: string; sizeBytes: number; kind: string; version?: number; validationStatus?: string; employeeId?: string | null; createdAt: string; taskId: string | null; projectId: string | null; task?: { id: string; title: string } | null };
export const useFiles = (f: { q?: string; kind?: string; projectId?: string; page: number }) =>
  useQuery({
    queryKey: ["files", f],
    enabled: useAuthed(),
    queryFn: () => api<Paged<FileItem>>(`/files?${new URLSearchParams(Object.entries({ ...f, page: String(f.page) }).filter(([, v]) => v) as [string, string][])}`),
  });

export const useActivityPage = (f: { employeeId?: string; kind?: string; before?: string }) =>
  useQuery({ queryKey: ["activity", "page", f], enabled: useAuthed(), queryFn: () => api<List<ActivityItem>>(`/activity?limit=40&${new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][])}`).then((r) => r.items) });

export type CompanyFull = Company & { defaultOfficeId: string | null; settings: { timezone?: string; workdayStart?: string; workdayEnd?: string; workingDays?: number[]; holidays?: string[]; attendance?: { mode: "recall" | "end"; since: string } | null; simulation?: { enabled?: boolean; speed?: number }; ai?: { maxDelegationDepth?: number; maxSubtasksPerPlan?: number; dailyTokenBudget?: number } }; stats: { employees: number; projects: number; offices: number; tasks: Record<string, number> } };
export const useCompany = () => useQuery({ queryKey: ["company"], enabled: useAuthed(), queryFn: () => api<CompanyFull>("/company") });
export const useModels = () => useQuery({ queryKey: ["ai", "models"], enabled: useAuthed(), staleTime: 60_000, queryFn: () => api<List<{ provider: string; configured: boolean; models: string[] }>>("/ai/models").then((r) => r.items) });
export const useUsage = () => useQuery({ queryKey: ["ai", "usage"], enabled: useAuthed(), queryFn: () => api<{ since: string; items: { model: string | null; runs: number; inputTokens: number; outputTokens: number }[] }>("/ai/usage") });
export const useLayoutVersions = (officeId: string | undefined) =>
  useQuery({ queryKey: ["layout-versions", officeId], enabled: useAuthed() && Boolean(officeId), queryFn: () => api<List<{ id: string; version: number; note: string; createdAt: string }>>(`/offices/${officeId}/layout-versions`).then((r) => r.items) });

/** Authenticated download (bearer header) → browser save; never exposes storage paths. */
export async function downloadFile(f: { id: string; name: string }) {
  const { API_URL } = await import("@/lib/env");
  const token = useAuth.getState().accessToken;
  const res = await fetch(`${API_URL}/files/${f.id}/download`, { headers: { Authorization: `Bearer ${token}` }, credentials: "include" });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Multipart upload with real progress (XMLHttpRequest). */
export function uploadFiles(files: File[], extra: Record<string, string>, onProgress: (pct: number) => void) {
  return uploadFilesCancelable(files, extra, onProgress).promise;
}

export function uploadFilesCancelable(files: File[], extra: Record<string, string>, onProgress: (pct: number) => void) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<{ items: FileItem[] }>(async (resolve, reject) => {
    const { API_URL } = await import("@/lib/env");
    const fd = new FormData();
    for (const f of files) fd.append("files", f);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    xhr.open("POST", `${API_URL}/files`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Authorization", `Bearer ${useAuth.getState().accessToken}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error?.message + (body?.error?.details ? `: ${[].concat(body.error.details).join("; ")}` : "")));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    xhr.send(fd);
  });
  return { promise, cancel: () => xhr.abort() };
}
