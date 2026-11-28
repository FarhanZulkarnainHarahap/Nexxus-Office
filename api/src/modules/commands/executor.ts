/**
 * Company command execution (phases 100–102, 108). A command moves characters by writing an explicit
 * CEO destination into EmployeeState.position (with `commandId`), which outranks the autonomous
 * routine (the simulation skips pinned employees). Real AI execution is never touched: status
 * WORKING/WAITING_* and currentTaskId are preserved.
 *
 * Completion is NOT assumed: per-employee status stays NAVIGATING until a client that renders the
 * office reports the character's actual arrival (POST /commands/:id/arrived) — see arrival() below.
 */
import { prisma, type Prisma, type EmployeeStatus } from "../../lib/prisma.js";
import { publishEvent } from "../../sockets/events.js";
import { simulationTick } from "../../simulation/routine.js";
import { presenceContext, recordPresence } from "../../simulation/attendance.js";
import type { CommandAction } from "./parser.js";

/** Actions whose arrival completes the command; the others keep the employee there until "resume". */
export const TRANSIENT: CommandAction[] = ["recall_office", "return_workstations"];

type Target = { objectId: string; point: number; activity: string; floorId: string; roomId: string | null } | null;
type Seat = { x: number; z: number };

const LABEL: Record<CommandAction, string> = {
  recall_office: "Called to the office by CEO",
  return_workstations: "Returning to workstation (CEO)",
  meeting: "Called to a meeting by CEO",
  break: "On a break (CEO)",
  move_to: "Directed by CEO",
  resume: "Back to schedule",
  end_shift: "Shift ended by CEO",
};

export async function loadOffice(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const office = company.defaultOfficeId ? await prisma.office.findUnique({ where: { id: company.defaultOfficeId }, include: { floors: { include: { objects: true, rooms: true } } } }) : null;
  const assets = new Map((await prisma.furnitureAsset.findMany({ select: { id: true, seats: true, interactionPoints: true, category: true } })).map((a) => [a.id, a]));
  return { company, office, assets };
}

/** Free seats of a room (chairs/sofas inside its bounds), excluding `taken` "<objectId>:<point>" keys. */
function roomSeats(office: NonNullable<Awaited<ReturnType<typeof loadOffice>>["office"]>, assets: Awaited<ReturnType<typeof loadOffice>>["assets"], roomId: string, taken: Set<string>, kinds = /chair|sofa|armchair|stool|bench/) {
  const out: { objectId: string; point: number; floorId: string }[] = [];
  for (const f of office.floors) {
    const room = f.rooms.find((r) => r.id === roomId);
    if (!room) continue;
    for (const o of f.objects) {
      if (!kinds.test(o.assetId) || Math.abs(o.x - room.x) > room.width / 2 || Math.abs(o.z - room.z) > room.depth / 2) continue;
      const seats = (assets.get(o.assetId)?.seats ?? []) as Seat[];
      seats.forEach((_, i) => {
        if (!taken.has(`${o.id}:${i}`)) out.push({ objectId: o.id, point: i, floorId: f.id });
      });
    }
  }
  return out;
}

export async function executeCommand(companyId: string, userId: string, source: string, text: string, action: CommandAction, employeeIds: string[], roomId: string | null) {
  const { company, office, assets } = await loadOffice(companyId);
  const employees = await prisma.employee.findMany({ where: { companyId, isActive: true, id: { in: employeeIds } }, include: { state: true }, orderBy: { createdAt: "asc" } });
  const cmd = await prisma.commandExecution.create({ data: { companyId, userId, source, text, action, destination: roomId ? { roomId } : undefined, status: "IN_PROGRESS" } });

  // company attendance override: recall = overtime/forced presence, end = everyone off duty, resume = schedule
  const settings = (company.settings ?? {}) as Record<string, unknown>;
  if (action === "recall_office" || action === "end_shift" || action === "resume") {
    const attendance = action === "resume" ? null : { mode: action === "end_shift" ? "end" : "recall", since: new Date().toISOString() };
    await prisma.company.update({ where: { id: companyId }, data: { settings: { ...settings, attendance } as Prisma.InputJsonValue } });
  }
  if (action === "resume" || action === "end_shift") {
    // release every active CEO pin, then let the schedule decide (immediately)
    await prisma.employeeCommandExecution.updateMany({ where: { employee: { companyId }, status: { in: ["ACCEPTED", "NAVIGATING", "ARRIVED"] } }, data: { status: "COMPLETED" } });
    for (const e of employees) await prisma.employeeCommandExecution.create({ data: { commandId: cmd.id, employeeId: e.id, status: "COMPLETED", reason: action === "resume" ? "Autonomous schedule resumed" : "Off-duty state applied by the schedule" } });
    await prisma.commandExecution.update({ where: { id: cmd.id }, data: { status: "COMPLETED" } });
    await simulationTick(new Date(), companyId);
    return finish(companyId, cmd.id);
  }

  // occupied spots: other employees' current targets
  const taken = new Set<string>();
  const others = await prisma.employeeState.findMany({ where: { employee: { companyId }, employeeId: { notIn: employees.map((e) => e.id) } } });
  for (const s of others) {
    const p = s.position as { objectId?: string; point?: number } | null;
    if (p?.objectId) taken.add(`${p.objectId}:${p.point ?? 0}`);
  }
  // meeting / break / room seat pools
  let pool: { objectId: string; point: number; floorId: string; roomId?: string }[] = [];
  let roomForPool: string | null = roomId;
  if (office && (action === "meeting" || action === "break" || action === "move_to")) {
    if (action === "break" && !roomForPool) {
      const lounge = office.floors.flatMap((f) => f.rooms).find((r) => r.kind === "lounge");
      roomForPool = lounge?.id ?? null;
    }
    if (action === "meeting" && !roomForPool) {
      // the meeting room with enough free seats for everyone
      for (const r of office.floors.flatMap((f) => f.rooms).filter((r) => r.kind === "meeting")) {
        if (roomSeats(office, assets, r.id, taken).length >= employees.length) {
          roomForPool = r.id;
          break;
        }
      }
    }
    if (roomForPool) pool = roomSeats(office, assets, roomForPool, taken, action === "break" ? /sofa|armchair|ottoman/ : /chair|sofa|armchair|stool|bench/);
    if (action === "meeting" && pool.length < employees.length) {
      // overflow: no single meeting room fits everyone → reserve seats in the other meeting rooms too
      const rooms = office.floors.flatMap((f) => f.rooms).filter((r) => r.kind === "meeting" && r.id !== roomForPool);
      for (const r of rooms) {
        if (pool.length >= employees.length) break;
        const seats = roomSeats(office, assets, r.id, new Set([...taken, ...pool.map((s) => `${s.objectId}:${s.point}`)]));
        pool.push(...seats.map((s) => ({ ...s, roomId: r.id })));
        roomForPool ??= r.id;
      }
    }
  }

  for (const e of employees) {
    let target: Target = null;
    let reason: string | null = null;
    const ws = office?.floors.flatMap((f) => f.objects).find((o) => o.id === e.workstationId);
    if (action === "recall_office" || action === "return_workstations") {
      if (ws) target = { objectId: ws.id, point: 0, activity: "desk", floorId: ws.floorId, roomId: ws.roomId };
      else reason = "No assigned workstation in the default office";
    } else {
      const seat = pool.shift();
      if (seat) target = { objectId: seat.objectId, point: seat.point, activity: action === "break" ? "rest" : action === "meeting" ? "meeting" : "rest", floorId: seat.floorId, roomId: seat.roomId ?? roomForPool };
      else reason = roomForPool ? "No free seat left in the destination room" : action === "meeting" ? "No meeting room with enough free seats" : "Destination room not found";
    }
    if (!target) {
      await prisma.employeeCommandExecution.create({ data: { commandId: cmd.id, employeeId: e.id, status: "BLOCKED", reason } });
      continue;
    }
    taken.add(`${target.objectId}:${target.point}`);
    const working = e.state && (e.state.currentTaskId || ["WORKING", "WAITING_INPUT", "WAITING_APPROVAL"].includes(e.state.status));
    const status: EmployeeStatus = working ? e.state!.status : action === "meeting" ? "IN_MEETING" : action === "break" ? "ON_BREAK" : "IDLE";
    const data = {
      status,
      activity: target.activity,
      activityLabel: LABEL[action],
      simulated: false,
      floorId: target.floorId,
      roomId: target.roomId,
      position: { objectId: target.objectId, point: target.point, activity: target.activity, commandId: cmd.id } as Prisma.InputJsonValue,
    };
    await prisma.employeeState.upsert({ where: { employeeId: e.id }, create: { employeeId: e.id, ...data }, update: data });
    await prisma.employeeCommandExecution.create({ data: { commandId: cmd.id, employeeId: e.id, status: "NAVIGATING", target: target as unknown as Prisma.InputJsonValue } });
    await publishEvent(companyId, "employee:status", await prisma.employeeState.findUniqueOrThrow({ where: { employeeId: e.id } }));
  }
  return finish(companyId, cmd.id);
}

/** A client rendering the office reports that the character actually reached the command target. */
export async function arrival(companyId: string, commandId: string, employeeId: string) {
  const run = await prisma.employeeCommandExecution.findFirst({ where: { commandId, employeeId, command: { companyId } }, include: { command: true } });
  if (!run) return null;
  if (run.status !== "NAVIGATING") return finish(companyId, commandId); // idempotent (several clients may report)
  const state = await prisma.employeeState.findUnique({ where: { employeeId } });
  if ((state?.position as { commandId?: string } | null)?.commandId !== commandId) return finish(companyId, commandId); // superseded by a newer command
  const done = TRANSIENT.includes(run.command.action as CommandAction);
  await prisma.employeeCommandExecution.update({ where: { id: run.id }, data: { status: done ? "COMPLETED" : "ARRIVED", arrivedAt: new Date() } });
  // the character is physically in the office now → check in (no-op when already checked in)
  await recordPresence(companyId, employeeId, true, { ...(await presenceContext(companyId)), source: "ceo-recall" });
  if (done) {
    // the destination becomes ordinary scheduled presence: hand back to the routine on its next tick
    await prisma.employeeState.update({ where: { employeeId }, data: { simulated: true } });
  }
  return finish(companyId, commandId);
}

export async function cancelCommand(companyId: string, commandId: string) {
  await prisma.employeeCommandExecution.updateMany({ where: { commandId, command: { companyId }, status: { in: ["PENDING", "ACCEPTED", "NAVIGATING", "ARRIVED"] } }, data: { status: "CANCELLED" } });
  await prisma.commandExecution.updateMany({ where: { id: commandId, companyId }, data: { status: "CANCELLED" } });
  await simulationTick(new Date(), companyId);
  return finish(companyId, commandId);
}

/** Recompute the command's overall status from its per-employee runs and broadcast it. */
export async function finish(companyId: string, commandId: string) {
  const cmd = await prisma.commandExecution.findFirstOrThrow({ where: { id: commandId, companyId }, include: { employees: { include: { employee: { select: { id: true, name: true, avatarUrl: true, role: { select: { title: true } } } } } } } });
  if (cmd.status !== "CANCELLED") {
    const st = cmd.employees.map((r) => r.status);
    const ok = (s: string) => s === "COMPLETED" || s === "ARRIVED";
    const next = !st.length ? "FAILED" : st.every(ok) ? "COMPLETED" : st.some((s) => s === "NAVIGATING" || s === "ACCEPTED" || s === "PENDING") ? "IN_PROGRESS" : st.some(ok) ? "PARTIAL" : "FAILED";
    if (next !== cmd.status) {
      await prisma.commandExecution.update({ where: { id: cmd.id }, data: { status: next } });
      cmd.status = next;
    }
  }
  await publishEvent(companyId, "command:updated", cmd);
  return cmd;
}
