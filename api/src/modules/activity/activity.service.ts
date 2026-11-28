import { prisma, type Prisma } from "../../lib/prisma.js";
import { publishEvent } from "../../sockets/events.js";

type ActivityInput = {
  companyId: string;
  kind: string;
  message: string;
  employeeId?: string | null;
  taskId?: string | null;
  simulated?: boolean;
  data?: Prisma.InputJsonValue;
};

/** Persists a real activity event and broadcasts it. Never call this with invented work. */
export async function recordActivity(input: ActivityInput) {
  const row = await prisma.activityLog.create({
    data: {
      companyId: input.companyId,
      kind: input.kind,
      message: input.message,
      employeeId: input.employeeId ?? null,
      taskId: input.taskId ?? null,
      simulated: input.simulated ?? false,
      data: input.data,
    },
    include: { employee: { select: { id: true, name: true, accentColor: true, avatarUrl: true } } },
  });
  await publishEvent(input.companyId, "activity:created", row);
  return row;
}
