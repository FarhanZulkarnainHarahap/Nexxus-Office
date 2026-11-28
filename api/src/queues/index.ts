import { Queue } from "bullmq";
import { createRedis } from "../lib/redis.js";
import { unavailable } from "../utils/errors.js";

export const TASK_QUEUE = "nexxus-tasks";
export const CHAT_QUEUE = "nexxus-chat";
export const DEAD_QUEUE = "nexxus-dead-letter";

export type TaskJob = { taskId: string; executionId: string };
export type ChatJob = { messageId: string; conversationId: string; userId: string; companyId: string };
/** A real AI reply by an @mentioned employee in a group chat (job name "group-reply" on the chat queue). */
export type GroupReplyJob = { groupMessageId: string; groupId: string; employeeId: string; companyId: string; userId: string };

let connection: ReturnType<typeof createRedis> | null = null;
let taskQueue: Queue<TaskJob> | null = null;
let chatQueue: Queue<ChatJob | GroupReplyJob> | null = null;
let deadQueue: Queue | null = null;

function conn() {
  connection ??= createRedis("queue");
  return connection;
}

export function queueReady(): boolean {
  return conn().status === "ready";
}

/** Readiness probe: actually round-trips to Redis (also opens the lazy connection). */
export async function pingQueue(timeoutMs = 1500): Promise<boolean> {
  try {
    const pong = await Promise.race([conn().ping(), new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), timeoutMs))]);
    return pong === "PONG";
  } catch {
    return false;
  }
}

/** Waits briefly for the (lazily opened) connection before giving up with a 503. */
async function assertReady() {
  if (queueReady()) return;
  if (!(await pingQueue(3000))) throw unavailable("Job queue (Redis) is unavailable; tasks cannot be started right now");
}

export function getTaskQueue() {
  taskQueue ??= new Queue<TaskJob>(TASK_QUEUE, {
    connection: conn(),
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: 1000, removeOnFail: 5000 },
  });
  return taskQueue;
}

export function getChatQueue() {
  chatQueue ??= new Queue<ChatJob | GroupReplyJob>(CHAT_QUEUE, {
    connection: conn(),
    defaultJobOptions: { attempts: 2, backoff: { type: "fixed", delay: 3000 }, removeOnComplete: 1000, removeOnFail: 5000 },
  });
  return chatQueue;
}

/** jobId = executionId makes enqueueing idempotent per execution attempt. */
export async function enqueueTask(job: TaskJob, delayMs = 0) {
  await assertReady();
  await getTaskQueue().add("execute", job, { jobId: job.executionId, delay: Math.max(0, delayMs) });
}

/** Final failures are copied to a dead-letter queue for inspection/replay (never auto-retried). */
export async function deadLetter(data: { taskId: string; executionId: string; error: string }) {
  deadQueue ??= new Queue(DEAD_QUEUE, { connection: conn() });
  await deadQueue.add("failed-task", { ...data, at: new Date().toISOString() }, { removeOnComplete: false, removeOnFail: false, attempts: 1 }).catch(() => undefined);
}

export async function queueStats() {
  deadQueue ??= new Queue(DEAD_QUEUE, { connection: conn() });
  const out: Record<string, Record<string, number>> = {};
  for (const [name, q] of [[TASK_QUEUE, getTaskQueue()], [CHAT_QUEUE, getChatQueue()], [DEAD_QUEUE, deadQueue]] as const) {
    out[name] = await q.getJobCounts("waiting", "active", "delayed", "completed", "failed");
  }
  return out;
}

export async function removeTaskJob(executionId: string) {
  if (!queueReady()) return;
  const job = await getTaskQueue().getJob(executionId);
  if (job && !(await job.isActive())) await job.remove().catch(() => undefined);
}

export async function enqueueGroupReply(job: GroupReplyJob) {
  await assertReady();
  await getChatQueue().add("group-reply", job, { jobId: `${job.groupMessageId}:${job.employeeId}` });
}

export async function enqueueChat(job: ChatJob) {
  await assertReady();
  await getChatQueue().add("reply", job, { jobId: job.messageId });
}

export async function closeQueues() {
  await taskQueue?.close();
  await deadQueue?.close();
  await chatQueue?.close();
  await connection?.quit().catch(() => undefined);
}
