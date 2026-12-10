import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import { prisma } from "../lib/prisma.js";
import { publishEvent } from "../sockets/events.js";
import { getEmployeeProvider } from "../ai/providers/registry.js";
import { ProviderError, type ChatMessage } from "../ai/providers/types.js";
import { employeeSystemPrompt } from "../ai/prompts/employee.js";
import type { ChatJob } from "../queues/index.js";

/** Generates an employee's chat reply, streaming deltas to the requesting user only. */
export async function processChat(job: Job<ChatJob>) {
  const { conversationId, userId, companyId, messageId } = job.data;
  if (await prisma.message.findFirst({ where: { conversationId, role: "assistant", replyToId: messageId } })) return { duplicate: true };
  const convo = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!convo?.employeeId) throw new UnrecoverableError("conversation has no employee");
  const employee = await prisma.employee.findUnique({ where: { id: convo.employeeId }, include: { role: true, company: true } });
  if (!employee) throw new UnrecoverableError("employee not found");

  const history = await prisma.message.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take: 20, include: { attachments: { include: { file: { select: { id: true, name: true, mimeType: true, sizeBytes: true } } } } } });
  const messages: ChatMessage[] = [
    { role: "system", content: employeeSystemPrompt(employee, employee.company.name) },
    ...history.reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: `${m.content}${m.attachments.length ? `\n\nAuthorized attachments (metadata only; do not claim their contents were read):\n${m.attachments.map(item => `- ${item.file.name} [fileId=${item.file.id}, ${item.file.mimeType}, ${item.file.sizeBytes} bytes]`).join("\n")}` : ""}` }) as ChatMessage),
  ];

  const provider = await getEmployeeProvider(employee.companyId, employee.providerId);
  const streamId = `${messageId}:reply`;
  try {
    if (!provider.configured()) throw new ProviderError("No AI provider is configured on the server", "not_configured", false);
    const result = await provider.stream({ messages, model: employee.model ?? undefined }, (delta) => {
      void publishEvent(companyId, "chat:stream", { conversationId, streamId, delta }, userId);
    });
    const reply = await prisma.message.create({ data: { conversationId, role: "assistant", content: result.content, replyToId: messageId } });
    await publishEvent(companyId, "chat:message", { ...reply, streamId }, userId);
    return { ok: true };
  } catch (err) {
    const pe = err instanceof ProviderError ? err : new ProviderError(String((err as Error)?.message ?? err), "upstream", true);
    const last = !pe.retryable || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (last) {
      const reply = await prisma.message.create({ data: { conversationId, role: "system", content: `⚠ ${employee.name} could not reply: ${pe.message}`, replyToId: messageId } });
      await publishEvent(companyId, "chat:message", { ...reply, streamId }, userId);
      throw new UnrecoverableError(pe.message);
    }
    throw pe;
  }
}
