"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuthed } from "./queries";
import type { ChatFile } from "@/types/api";

export type CommandAction = "recall_office" | "return_workstations" | "meeting" | "break" | "resume" | "move_to" | "end_shift";
export type EmployeeRun = {
  id: string;
  employeeId: string;
  status: "PENDING" | "ACCEPTED" | "NAVIGATING" | "ARRIVED" | "COMPLETED" | "BLOCKED" | "FAILED" | "CANCELLED";
  reason: string | null;
  arrivedAt: string | null;
  employee: { id: string; name: string; avatarUrl: string | null; role: { title: string } };
};
export type Command = { id: string; action: CommandAction; text: string; source: string; status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED"; createdAt: string; employees: EmployeeRun[] };
export type GroupMember = { employeeId: string; employee: { id: string; name: string; avatarUrl: string | null; accentColor: string; role: { key: string; title: string } } };
export type ChatGroup = { id: string; key: string | null; name: string; description: string; kind: string; members: GroupMember[]; lastMessage: GroupMessage | null };
export type GroupMessage = {
  id: string;
  groupId: string;
  authorKind: "user" | "employee" | "system";
  content: string;
  automated: boolean;
  pinned: boolean;
  commandId: string | null;
  replyToId: string | null;
  createdAt: string;
  employee: { id: string; name: string; avatarUrl: string | null; accentColor: string; role: { title: string; key: string } } | null;
  attachments: { id: string; file: ChatFile }[];
};
export type WorldClock = { now: string; timezone: string; simulatedMinute: number; clockMode: string; schedule: { start: string; end: string; workingDays: number[] }; attendance: { mode: "recall" | "end"; since: string } | null; shift: "working-hours" | "off-duty" | "overtime" | "ended-by-ceo" };

export const useGroups = () => useQuery({ queryKey: ["groups"], enabled: useAuthed(), queryFn: () => api<ChatGroup[]>("/chat/groups") });
export const useGroupMessages = (groupId: string | undefined, q?: string) =>
  useQuery({ queryKey: ["group-messages", groupId, q ?? ""], enabled: useAuthed() && Boolean(groupId), queryFn: () => api<GroupMessage[]>(`/chat/groups/${groupId}/messages${q ? `?q=${encodeURIComponent(q)}` : ""}`) });
export const useCommands = () => useQuery({ queryKey: ["commands"], enabled: useAuthed(), queryFn: () => api<Command[]>("/commands") });
export const useWorldClock = () => useQuery({ queryKey: ["world-clock"], enabled: useAuthed(), refetchInterval: 30_000, queryFn: () => api<WorldClock>("/world/clock") });

export const postGroupMessage = (groupId: string, content: string, replyToId?: string | null, fileIds: string[] = []) =>
  api<{ message: GroupMessage; command?: Command; repliesQueued?: number }>(`/chat/groups/${groupId}/messages`, { method: "POST", body: { content, replyToId: replyToId ?? null, fileIds } });
/** Execute a command from free text (falls back with {recognized:false}) or a structured quick action. */
export const issueCommand = (body: { text?: string; action?: CommandAction; employeeIds?: string[]; source: "ai-command" | "quick-action" | "group-chat" | "api" }) =>
  api<{ recognized: true; command: Command } | { recognized: false }>("/commands", { method: "POST", body });

export type AttendanceRecord = { id: string; employeeId: string; date: string; checkInAt: string; checkOutAt: string | null; source: "schedule" | "ceo-recall"; late: boolean; overtime: boolean; earlyLeave: boolean; employee: { id: string; name: string; avatarUrl: string | null } };
export const useAttendance = (date?: string) =>
  useQuery({ queryKey: ["attendance", date ?? "today"], enabled: useAuthed(), refetchInterval: 30_000, queryFn: () => api<{ date: string; items: AttendanceRecord[] }>(`/company/attendance${date ? `?date=${date}` : ""}`) });
export const useScheduleHistory = () =>
  useQuery({ queryKey: ["schedule-history"], enabled: useAuthed(), queryFn: () => api<{ id: string; at: string; change: Record<string, unknown> }[]>("/company/schedule-history") });
