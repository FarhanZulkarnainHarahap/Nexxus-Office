/**
 * OpenAPI 3.1 description of /api/v1. Paths and auth are complete; request/response bodies are
 * summarised — the Zod schemas in each route file are the authoritative validation contract.
 */
type Op = { summary: string; auth?: boolean; body?: string; params?: string[] };

const R: Record<string, Partial<Record<"get" | "post" | "patch" | "put" | "delete", Op>>> = {
  "/health": { get: { summary: "Liveness probe", auth: false } },
  "/ready": { get: { summary: "Readiness (database + Redis)", auth: false } },
  "/auth/register": { post: { summary: "Create company + owner account", auth: false, body: "email, password (≥10), name, companyName" } },
  "/auth/login": { post: { summary: "Sign in; sets httpOnly refresh cookie", auth: false, body: "email, password" } },
  "/auth/refresh": { post: { summary: "Rotate refresh token (requires X-Requested-With: nexxus)", auth: false } },
  "/auth/logout": { post: { summary: "Revoke session family (requires X-Requested-With)", auth: false } },
  "/auth/logout-all": { post: { summary: "Revoke every session of the current user" } },
  "/auth/me": { get: { summary: "Current user and company" } },
  "/employees": { get: { summary: "List employees with live state" }, post: { summary: "Create employee", body: "name, roleId, personality?, instructions?, accentColor?, model?, skills[]" } },
  "/employees/{id}": { get: { summary: "Get employee" }, patch: { summary: "Update employee" }, delete: { summary: "Deactivate employee (soft delete)" } },
  "/employees/{id}/activity": { get: { summary: "Employee activity log" } },
  "/employees/{id}/tasks": { get: { summary: "Employee tasks" } },
  "/employees/{id}/memory": { get: { summary: "Employee memory entries" } },
  "/projects": { get: { summary: "List projects (progress derived from tasks)" }, post: { summary: "Create project", body: "name, description?, status?, dueDate?" } },
  "/projects/{id}": { get: { summary: "Get project" }, patch: { summary: "Update project" }, delete: { summary: "Delete project" } },
  "/projects/{id}/tasks": { get: { summary: "Project tasks" } },
  "/tasks": { get: { summary: "List tasks (?status, assigneeId, projectId, scope=mine|team)" }, post: { summary: "Create task", body: "title, description?, kind?, priority?, projectId?, assigneeId?, requiresApproval?, dependsOn[], idempotencyKey?, autoStart?, scheduledFor?, fileIds[]" } },
  "/tasks/search": { get: { summary: "Paginated task search (?q, status, assigneeId, projectId, page, pageSize) → {items, total}" } },
  "/tasks/{id}": { get: { summary: "Get task" }, patch: { summary: "Update task" } },
  "/tasks/{id}/start": { post: { summary: "Queue task for background execution" } },
  "/tasks/{id}/pause": { post: { summary: "Pause (aborts in-flight provider call)" } },
  "/tasks/{id}/resume": { post: { summary: "Resume a paused task" } },
  "/tasks/{id}/cancel": { post: { summary: "Cancel task" } },
  "/tasks/{id}/approve": { post: { summary: "Approve or reject a deliverable", body: "approved, note?" } },
  "/tasks/{id}/input": { post: { summary: "Answer an agent's questions (WAITING_INPUT) and re-queue", body: "answer" } },
  "/tasks/{id}/subtasks": { get: { summary: "Subtasks created by PM orchestration" } },
  "/tasks/{id}/communications": { get: { summary: "Agent-to-agent communication records" } },
  "/tasks/{id}/logs": { get: { summary: "Execution logs" } },
  "/tasks/{id}/deliverables": { get: { summary: "Deliverable files (download via /files/{id}/download)" } },
  "/offices": { get: { summary: "List offices (default office first, isDefault flag)" }, post: { summary: "Create office", body: "name, location?" } },
  "/offices/{id}": { get: { summary: "Get office" }, patch: { summary: "Update office" } },
  "/offices/{id}/layout": { get: { summary: "Floors, rooms and objects" }, put: { summary: "Replace layout (validated, versioned)", body: "baseVersion, note?, objects[]" } },
  "/offices/{id}/floors": { get: { summary: "List floors" }, post: { summary: "Add floor", body: "name?, width?, depth?" } },
  "/offices/{id}/rooms": { get: { summary: "List rooms" } },
  "/offices/{id}/layout-versions": { get: { summary: "Layout version history (latest 200 kept)" } },
  "/offices/{id}/layout-versions/{version}/rollback": { post: { summary: "Restore a snapshot as a new layout version (admins)" } },
  "/offices/{id}/floors/{floorId}/rooms": { post: { summary: "Create room (bounds, overlap and door checks)", body: "name, kind?, x, z, width, depth, floorMaterial?, wallMaterial?, doors[], baseVersion?" } },
  "/offices/{id}/rooms/{roomId}": { patch: { summary: "Resize/move/restyle room (validated)", body: "partial room fields, baseVersion?" }, delete: { summary: "Delete room (objects are kept and unassigned)" } },
  "/furniture": { get: { summary: "Furniture catalog (?category, q)" } },
  "/furniture/categories": { get: { summary: "Catalog categories" } },
  "/furniture/{id}": { get: { summary: "Furniture asset" } },
  "/office-objects": { post: { summary: "Place object (bounds-checked)", body: "floorId, roomId?, assetId, x, y?, z, rotationY?, scale?, materials?" } },
  "/office-objects/{id}": { patch: { summary: "Move/rotate/scale object" }, delete: { summary: "Remove object" } },
  "/conversations": { get: { summary: "List conversations" }, post: { summary: "Start conversation with an employee", body: "employeeId, title?" } },
  "/conversations/{id}/messages": { get: { summary: "Messages" }, post: { summary: "Send message; reply streams over Socket.IO (chat:stream)", body: "content" } },
  "/activity": { get: { summary: "Activity feed (?limit, before, employeeId)" } },
  "/notifications": { get: { summary: "Notifications + unread count" } },
  "/notifications/read": { post: { summary: "Mark notifications read", body: "ids?" } },
  "/ai/providers": { get: { summary: "Provider status (no credentials)" } },
  "/ai/usage": { get: { summary: "Token usage, last 30 days" } },
  "/ai/providers/{id}/test": { post: { summary: "Live provider probe: chat, streaming, JSON mode, tool calling (admins; BLOCKED when not configured)" } },
  "/ai/models": { get: { summary: "Model discovery via the provider's /models endpoint" } },
  "/public/office": { get: { summary: "Public viewer: showcase office + floors (no login; PUBLIC_VIEW_COMPANY_ID)", auth: false } },
  "/public/office/layout": { get: { summary: "Public viewer: showcase office layout (read-only)", auth: false } },
  "/public/furniture": { get: { summary: "Public viewer: furniture catalog for rendering", auth: false } },
  "/public/employees": { get: { summary: "Public viewer: employees with live visual state (no task details)", auth: false } },
  "/company": { get: { summary: "Company profile, settings and stats" }, patch: { summary: "Update company profile and settings (owner/admin)", body: "name?, defaultOfficeId?, settings{timezone, workday, simulation, ai}" } },
  "/company/attendance": { get: { summary: "Attendance records (check-in/out, late, overtime, early leave) for a company-local date (?date=YYYY-MM-DD)" } },
  "/company/schedule-history": { get: { summary: "Saved changes to working hours, days, holidays and timezone (from the audit log)" } },
  "/files": { get: { summary: "List files (?q, kind, projectId, taskId, page, pageSize)" }, post: { summary: "Upload files (multipart field `files`, ≤10, ≤25 MB each, type allowlist + magic-byte check)", body: "multipart/form-data" } },
  "/files/{id}": { delete: { summary: "Delete file" } },
  "/files/{id}/download": { get: { summary: "Authorized download (attachment, nosniff, audited)" } },
  "/files/{id}/preview": { get: { summary: "Text preview (≤512 KB) for text-like files" } },
  "/interior-design/proposals": { get: { summary: "List design proposals" }, post: { summary: "Generate validated layout options (nothing applied)", body: "officeId, roomId, prompt" } },
  "/interior-design/proposals/{id}": { get: { summary: "Proposal with options and validation results" } },
  "/interior-design/proposals/{id}/approve": { post: { summary: "Apply one option (transactional, version-checked, snapshot for rollback)", body: "optionIndex, force?" } },
  "/interior-design/proposals/{id}/reject": { post: { summary: "Reject proposal" } },
  "/system/queues": { get: { summary: "Queue and dead-letter counts (admins)" } },
  "/openapi.json": { get: { summary: "This document", auth: false } },
  "/commands": { get: { summary: "Recent company commands with per-employee status" }, post: { summary: "Parse (ID/EN, deterministic) and execute a company command; {recognized:false} if not a command", body: "text? | action?, employeeIds?, roomId?, source" } },
  "/commands/{id}": { get: { summary: "Command with per-employee execution status" } },
  "/commands/{id}/arrived": { post: { summary: "Client report: the character physically reached its command destination", body: "employeeId" } },
  "/commands/{id}/cancel": { post: { summary: "Cancel the remaining per-employee executions" } },
  "/commands/{id}/retry": { post: { summary: "Retry blocked/failed/cancelled employees" } },
  "/world/clock": { get: { summary: "Authoritative world clock, schedule, attendance override and shift status" } },
  "/chat/groups": { get: { summary: "Chat groups (default company/department groups created idempotently)" }, post: { summary: "Create a custom group", body: "name, description?, employeeIds[], kind?" } },
  "/chat/groups/{id}": { patch: { summary: "Edit group name/description/members" } },
  "/chat/groups/{id}/messages": { get: { summary: "Messages (?before, q search)" }, post: { summary: "Post a message; commands are executed, @mentioned employees (max 2) reply via the worker", body: "content, replyToId?" } },
  "/chat/groups/{id}/messages/{mid}/pin": { post: { summary: "Toggle pinned message" } },
};

export const OPENAPI_ROUTES = R;

export function openApiDocument() {
  const paths: Record<string, unknown> = {};
  for (const [path, ops] of Object.entries(R)) {
    paths[path] = Object.fromEntries(
      Object.entries(ops).map(([method, op]) => [
        method,
        {
          summary: op.summary,
          security: op.auth === false ? [] : [{ bearer: [] }],
          parameters: [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })),
          ...(op.body ? { requestBody: { required: true, description: op.body, content: { "application/json": { schema: { type: "object" } } } } } : {}),
          responses: { "200": { description: "OK" }, "400": { description: "Validation error" }, "401": { description: "Unauthenticated" }, "404": { description: "Not found" } },
        },
      ]),
    );
  }
  return {
    openapi: "3.1.0",
    info: { title: "Nexxus API", version: "0.2.0", description: "Errors use { error: { code, message, details? } }." },
    servers: [{ url: "/api/v1" }],
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
    paths,
  };
}
