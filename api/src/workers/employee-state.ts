import { prisma, type EmployeeStatus, type Prisma } from "../lib/prisma.js";
import { publishEvent } from "../sockets/events.js";

export async function setEmployeeState(
  companyId: string,
  employeeId: string,
  state: { status: EmployeeStatus; activity: string; activityLabel?: string | null; currentTaskId?: string | null; position?: Prisma.InputJsonValue },
) {
  const row = await prisma.employeeState.upsert({
    where: { employeeId },
    create: { employeeId, simulated: false, ...state },
    update: { simulated: false, ...state },
  });
  await publishEvent(companyId, "employee:status", row);
  return row;
}
