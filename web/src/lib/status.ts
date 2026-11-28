import type { EmployeeStatus, TaskStatus } from "@/types/api";

export const employeeStatusMeta: Record<EmployeeStatus, { label: string; tone: "success" | "warning" | "danger" | "muted" | "primary" }> = {
  OFFLINE: { label: "Offline", tone: "muted" },
  IDLE: { label: "Available", tone: "success" },
  WORKING: { label: "Working", tone: "primary" },
  WAITING_INPUT: { label: "Needs input", tone: "warning" },
  WAITING_APPROVAL: { label: "Awaiting approval", tone: "warning" },
  IN_MEETING: { label: "In meeting", tone: "primary" },
  ON_BREAK: { label: "On break", tone: "muted" },
};

export const taskStatusMeta: Record<TaskStatus, { label: string; tone: "muted" | "primary" | "success" | "warning" | "danger" }> = {
  PENDING: { label: "Pending", tone: "muted" },
  QUEUED: { label: "Queued", tone: "primary" },
  PLANNING: { label: "Planning", tone: "primary" },
  RUNNING: { label: "Running", tone: "primary" },
  WAITING_INPUT: { label: "Needs input", tone: "warning" },
  WAITING_APPROVAL: { label: "Review", tone: "warning" },
  PAUSED: { label: "Paused", tone: "muted" },
  COMPLETED: { label: "Done", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "muted" },
};
