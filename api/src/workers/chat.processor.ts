import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import { prisma } from "../lib/prisma.js";
import { publishEvent } from "../sockets/events.js";
import { getProvider } from "../ai/providers/registry.js";
import { ProviderError, type ChatMessage } from "../ai/providers/types.js";
import { employeeSystemPrompt } from "../ai/prompts/employee.js";
import type { ChatJob } from "../queues/index.js";

/** Generates an employee's chat reply, streaming deltas to the requesting user only. */
export async function processChat(job: Job<ChatJob>) {
  const { conversationId, userId, companyId, messageId } = job.data;
  if (await prisma.message.findFirst({ where: { conversationId, role: "assistant", taskId: messageId } })) return { duplicate: true };
  const convo = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!convo?.employeeId) throw new UnrecoverableError("conversation has no employee");
  const employee = await prisma.employee.findUnique({ where: { id: convo.employeeId }, include: { role: true, company: true } });
  if (!employee) throw new UnrecoverableError("employee not found");

  const history = await prisma.message.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take: 20 });
  const messages: ChatMessage[] = [
    { role: "system", content: employeeSystemPrompt(employee, employee.company.name) },
    ...history.reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }) as ChatMessage),
  ];

  const provider = getProvider(employee.providerId ?? undefined);
  const streamId = `${messageId}:reply`;
  try {
    if (!provider.configured()) throw new ProviderError("No AI provider is configured on the server", "not_configured", false);
    const result = await provider.stream({ messages, model: employee.model ?? undefined }, (delta) => {
      void publishEvent(companyId, "chat:stream", { conversationId, streamId, delta }, userId);
    });
    // taskId field reused as "in reply to" marker for idempotency.
    const reply = await prisma.message.create({ data: { conversationId, role: "assistant", content: result.content, taskId: messageId } });
    await publishEvent(companyId, "chat:message", { ...reply, streamId }, userId);
    return { ok: true };
  } catch (err) {
    const pe = err instanceof ProviderError ? err : new ProviderError(String((err as Error)?.message ?? err), "upstream", true);
    const last = !pe.retryable || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (last) {
      const reply = await prisma.message.create({ data: { conversationId, role: "system", content: `⚠ ${employee.name} could not reply: ${pe.message}`, taskId: messageId } });
      await publishEvent(companyId, "chat:message", { ...reply, streamId }, userId);
      throw new UnrecoverableError(pe.message);
    }
    throw pe;
  }
}
