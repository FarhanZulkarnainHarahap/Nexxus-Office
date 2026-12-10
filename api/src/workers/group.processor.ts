import type { Job } from "bullmq";
import { UnrecoverableError } from "bullmq";
import { prisma } from "../lib/prisma.js";
import { publishEvent } from "../sockets/events.js";
import { getEmployeeProvider } from "../ai/providers/registry.js";
import { ProviderError, type ChatMessage } from "../ai/providers/types.js";
import { employeeSystemPrompt } from "../ai/prompts/employee.js";
import type { GroupReplyJob } from "../queues/index.js";

/**
 * Real AI reply of an @mentioned employee in a group chat. Context: the employee's own system prompt
 * plus the last 20 group messages (authors labelled). Failures are reported honestly in the group.
 */
export async function processGroupReply(job: Job<GroupReplyJob>) {
  const { groupMessageId, groupId, employeeId, companyId } = job.data;
  if (await prisma.groupMessage.findFirst({ where: { groupId, employeeId, replyToId: groupMessageId, automated: false } })) return { duplicate: true };
  const employee = await prisma.employee.findFirst({ where: { id: employeeId, companyId }, include: { role: true, company: true } });
  if (!employee) throw new UnrecoverableError("employee not found");
  const history = await prisma.groupMessage.findMany({ where: { groupId }, orderBy: { createdAt: "desc" }, take: 20, include: { employee: { select: { name: true } }, attachments: { include: { file: { select: { id: true, name: true, mimeType: true, sizeBytes: true } } } } } });
  const group = await prisma.chatGroup.findUniqueOrThrow({ where: { id: groupId } });
  const messages: ChatMessage[] = [
    { role: "system", content: `${employeeSystemPrompt(employee, employee.company.name)}\n\nYou are replying in the group chat "${group.name}". Reply briefly as ${employee.name}; only answer what is addressed to you. Do not claim to have done work you have not done.` },
    ...history.reverse().map((m) => ({ role: m.employeeId === employeeId ? "assistant" : "user", content: `${m.authorKind === "user" ? "CEO" : (m.employee?.name ?? "System")}: ${m.content}${m.attachments.length ? `\nAttachments (metadata only): ${m.attachments.map(item => `${item.file.name} [${item.file.id}, ${item.file.mimeType}, ${item.file.sizeBytes} bytes]`).join(", ")}` : ""}` }) as ChatMessage),
  ];
  const provider = await getEmployeeProvider(employee.companyId, employee.providerId);
  const include = { employee: { select: { id: true, name: true, avatarUrl: true, accentColor: true, role: { select: { title: true, key: true } } } } };
  try {
    if (!provider.configured()) throw new ProviderError("No AI provider is configured on the server", "not_configured", false);
    const result = await provider.chat({ messages, model: employee.model ?? undefined });
    const reply = await prisma.groupMessage.create({ data: { groupId, authorKind: "employee", employeeId, content: result.content.trim() || "…", replyToId: groupMessageId }, include });
    await publishEvent(companyId, "group:message", reply);
    return { ok: true };
  } catch (err) {
    const pe = err instanceof ProviderError ? err : new ProviderError(String((err as Error)?.message ?? err), "upstream", true);
    if (!pe.retryable || job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
      const note = await prisma.groupMessage.create({ data: { groupId, authorKind: "system", automated: true, content: `⚠ ${employee.name} could not reply: ${pe.message}`, replyToId: groupMessageId }, include });
      await publishEvent(companyId, "group:message", note);
      throw new UnrecoverableError(pe.message);
    }
    throw pe;
  }
}
