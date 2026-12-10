// Shapes returned by nexxus-api (/api/v1). Keep in sync with the Express routes.

export type User = { id: string; email: string; name: string; role: string; companyId: string };
export type Company = { id: string; name: string; level: number; xp: number };

export type EmployeeStatus = "OFFLINE" | "IDLE" | "WORKING" | "WAITING_INPUT" | "WAITING_APPROVAL" | "IN_MEETING" | "ON_BREAK";

export type EmployeeState = {
  employeeId: string;
  status: EmployeeStatus;
  activity: string;
  activityLabel: string | null;
  simulated: boolean;
  currentTaskId: string | null;
  floorId: string | null;
  roomId: string | null;
  position?: { objectId?: string; point?: number; activity?: string; commandId?: string } | null;
  updatedAt: string;
};

export type Employee = {
  id: string;
  name: string;
  accentColor: string;
  avatarUrl: string | null;
  modelUrl: string | null;
  personality: string;
  workstationId: string | null;
  role: { id: string; key: string; title: string };
  state: EmployeeState | null;
  skills: { name: string; level: number }[];
  currentTask: { id: string; title: string; status: TaskStatus } | null;
};

export type TaskStatus = "PENDING" | "QUEUED" | "PLANNING" | "RUNNING" | "WAITING_INPUT" | "WAITING_APPROVAL" | "PAUSED" | "COMPLETED" | "FAILED" | "CANCELLED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type Task = {
  id: string;
  title: string;
  description: string;
  kind: string;
  status: TaskStatus;
  priority: TaskPriority;
  error: string | null;
  requiresApproval: boolean;
  createdAt: string;
  updatedAt: string;
  assignee: { id: string; name: string; accentColor: string; avatarUrl?: string | null; role: { title: string; key: string } } | null;
  project: { id: string; name: string } | null;
};

export type ProjectStatus = "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
export type Project = {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  progress: number;
  taskCount: number;
  completedCount: number;
  updatedAt: string;
};

export type ActivityItem = {
  id: string;
  kind: string;
  message: string;
  simulated: boolean;
  createdAt: string;
  taskId: string | null;
  employee: { id: string; name: string; accentColor: string; avatarUrl?: string | null } | null;
};

/** Durable, sanitized execution evidence delivered via Socket.IO and /events/replay. */
export type ExecutionEvent = {
  id: string;
  companyId: string;
  sequence: number;
  type: string;
  employeeId: string | null;
  taskId: string | null;
  executionId: string | null;
  visibility: "company" | "private";
  payload: Record<string, unknown>;
  createdAt: string;
};

export type FormField = { id: string; label: string; kind: string; required: boolean; description?: string; placeholder?: string; defaultValue?: unknown; options?: { value: string; label: string }[]; min?: number; max?: number; visibleWhen?: { field: string; equals: string | number | boolean | null } };
export type InteractionRequest = { id: string; taskId: string; kind: string; version: number; status: "PENDING" | "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED"; schema: { id: string; version: 1; title: string; description?: string; fields: FormField[] }; draft: Record<string, unknown> | null; response: Record<string, unknown> | null; createdAt: string };

export type Room = { id: string; key: string; name: string; kind: string; x: number; z: number; width: number; depth: number; floorMaterial: string; wallMaterial: string; doors?: { edge: "north" | "south" | "east" | "west"; at: number; width: number }[] };
export type OfficeObject = {
  id: string;
  floorId: string;
  roomId: string | null;
  assetId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  materials: Record<string, string>;
  meta: Record<string, unknown>;
};
export type Floor = { id: string; level: number; name: string; elevation: number; width: number; depth: number; rooms: Room[]; objects: OfficeObject[] };
export type OfficeLayout = { officeId: string; version: number; floors: Floor[] };
export type Office = { id: string; name: string; location: string; floors: { id: string; level: number; name: string }[] };

export type InteractionPoint = { kind: string; x: number; y: number; z: number; facing: number };
export type MaterialOption = { slot: string; label: string; choices: { id: string; tint: string }[] };

export type FurnitureAsset = {
  id: string;
  name: string;
  category: string;
  width: number;
  depth: number;
  height: number;
  source: string;
  license: string;
  modelUrl: string | null;
  lodUrls?: string[];
  thumbnailUrl: string | null;
  placementRules: { onSurface?: boolean; mountHeight?: number };
  placement: "floor" | "surface" | "wall" | "ceiling";
  defaultRotation: number;
  defaultScale: number;
  collision: { type?: "box" | "none" | "doorway"; width?: number; depth?: number; height?: number };
  interactionPoints: InteractionPoint[];
  seats: InteractionPoint[];
  materialOptions: MaterialOption[];
  triangles: number | null;
  sourceUrl: string | null;
  author: string | null;
  attribution: string | null;
  aliasOf: string | null;
};

export type Notification = { id: string; kind: string; title: string; body: string; readAt: string | null; createdAt: string };

export type Conversation = { id: string; employeeId: string | null; title: string; updatedAt: string };
export type ChatFile = { id: string; name: string; mimeType: string; sizeBytes: number; kind: string; version: number; validationStatus: string; employeeId?: string | null; projectId: string | null; taskId: string | null; createdAt: string };
export type Message = { id: string; conversationId: string; role: "user" | "assistant" | "system"; content: string; taskId?: string | null; replyToId?: string | null; replyTo?: { id: string; content: string; role: string } | null; attachments?: { id: string; file: ChatFile }[]; interaction?: InteractionRequest | null; createdAt: string };

export type ProviderInfo = { id: string; name: string; configured: boolean; defaultModel: string | null; health: { ok: boolean; error?: string; latencyMs?: number } };

export type List<T> = { items: T[] };
