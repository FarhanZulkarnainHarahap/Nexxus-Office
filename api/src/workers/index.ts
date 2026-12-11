import type { Job } from "bullmq";
import { Worker } from "bullmq";
import { createRedis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { CHAT_QUEUE, TASK_QUEUE, enqueueTask, closeQueues, getTaskQueue, type ChatJob, type GroupReplyJob, type TaskJob } from "../queues/index.js";
import { closeEventPublisher } from "../sockets/events.js";
import { processTask } from "./task.processor.js";
import { processChat } from "./chat.processor.js";
import { processGroupReply } from "./group.processor.js";
import { Queue } from "bullmq";
import { simulationTick } from "../simulation/routine.js";
import { recoverInterruptedOperations } from "../ai/runtime/operation-graph.js";
import { env } from "../config/env.js";
import { startRelay } from "../ai/coding/llm-relay.js";

/** LLM relay for the OpenHands sandbox: the real 9router key stays in this process. */
const relay = env.OPENHANDS_LLM_RELAY_PORT && env.AI_PROVIDER_BASE_URL
  ? startRelay(env.OPENHANDS_LLM_RELAY_PORT, { upstreamBaseUrl: env.AI_PROVIDER_BASE_URL, upstreamApiKey: env.AI_PROVIDER_API_KEY })
  : null;

/** Repeatable daily-life simulation tick (BullMQ scheduler; one per cluster thanks to the jobId). */
const SIM_QUEUE = "nexxus-simulation";
const simQueue = new Queue(SIM_QUEUE, { connection: createRedis("sim-queue") });
void simQueue.upsertJobScheduler("simulation-tick", { every: 30_000 }, { name: "tick", opts: { removeOnComplete: 50, removeOnFail: 50 } });
const simWorker = new Worker(SIM_QUEUE, async () => ({ changed: await simulationTick() }), { connection: createRedis("worker-sim"), concurrency: 1 });

const taskWorker = new Worker<TaskJob>(TASK_QUEUE, processTask, { connection: createRedis("worker-tasks"), concurrency: 4, lockDuration: 60_000 });
const chatWorker = new Worker<ChatJob | GroupReplyJob>(CHAT_QUEUE, (job) => (job.name === "group-reply" ? processGroupReply(job as Job<GroupReplyJob>) : processChat(job as Job<ChatJob>)), { connection: createRedis("worker-chat"), concurrency: 8 });

for (const w of [taskWorker, chatWorker, simWorker]) {
  w.on("failed", (job, err) => logger.warn({ queue: w.name, jobId: job?.id, err: err.message }, "job failed"));
  w.on("error", (err) => logger.error({ queue: w.name, err: err.message }, "worker error"));
}

/**
 * Recovery: tasks left QUEUED/RUNNING by a crash whose job no longer exists are re-enqueued.
 * BullMQ's stalled-job detection covers jobs that still exist.
 */
async function recover() {
  const operations = await recoverInterruptedOperations();
  if (operations.safe || operations.reconcileRequired) logger.info({ operations }, "recovered interrupted operations");
  const orphans = await prisma.task.findMany({ where: { status: { in: ["QUEUED", "RUNNING", "PLANNING"] } }, select: { id: true, input: true, executions: { orderBy: { attempt: "desc" }, take: 1 } } });
  for (const t of orphans) {
    if ((t.input as { phase?: string } | null)?.phase === "monitoring") continue; // waiting for its subtasks, not a lost job
    const exec = t.executions[0];
    if (!exec) continue;
    const job = await getTaskQueue().getJob(exec.id);
    if (!job) {
      await prisma.task.update({ where: { id: t.id }, data: { status: "QUEUED" } });
      await enqueueTask({ taskId: t.id, executionId: exec.id }).catch((err) => logger.warn({ err: err.message }, "recovery enqueue failed"));
      logger.info({ taskId: t.id }, "recovered orphaned task");
    }
  }
}

taskWorker.on("ready", () => {
  logger.info("nexxus worker ready");
  setTimeout(() => void recover().catch((err) => logger.error({ err }, "recovery failed")), 1000);
});

async function shutdown() {
  logger.info("worker shutting down");
  await Promise.all([taskWorker.close(), chatWorker.close(), simWorker.close(), simQueue.close()]);
  relay?.close();
  await closeQueues();
  await closeEventPublisher();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
