import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { employeesRouter } from "../modules/employees/employees.routes.js";
import { projectsRouter } from "../modules/projects/projects.routes.js";
import { tasksRouter } from "../modules/tasks/tasks.routes.js";
import { officesRouter } from "../modules/office/office.routes.js";
import { furnitureRouter, officeObjectsRouter } from "../modules/furniture/furniture.routes.js";
import { conversationsRouter } from "../modules/chat/chat.routes.js";
import { activityRouter } from "../modules/activity/activity.routes.js";
import { notificationsRouter } from "../modules/notifications/notifications.routes.js";
import { aiRouter } from "../modules/ai/ai.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { companyRouter } from "../modules/company/company.routes.js";
import { filesRouter } from "../modules/files/files.routes.js";
import { interiorRouter } from "../modules/interior/interior.routes.js";
import { commandsRouter, worldRouter } from "../modules/commands/commands.routes.js";
import { groupsRouter } from "../modules/groups/groups.routes.js";
import { publicRouter } from "../modules/public/public.routes.js";
import { eventsRouter } from "../modules/events/events.routes.js";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/public", publicRouter); // read-only showcase, no login

// Everything below requires a valid access token.
apiRouter.use(requireAuth);
apiRouter.use("/employees", employeesRouter);
apiRouter.use("/projects", projectsRouter);
apiRouter.use("/tasks", tasksRouter);
apiRouter.use("/offices", officesRouter);
apiRouter.use("/furniture", furnitureRouter);
apiRouter.use("/office-objects", officeObjectsRouter);
apiRouter.use("/conversations", conversationsRouter);
apiRouter.use("/activity", activityRouter);
apiRouter.use("/events", eventsRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/company", companyRouter);
apiRouter.use("/files", filesRouter);
apiRouter.use("/interior-design", interiorRouter);
apiRouter.use("/commands", commandsRouter);
apiRouter.use("/world", worldRouter);
apiRouter.use("/chat/groups", groupsRouter);
