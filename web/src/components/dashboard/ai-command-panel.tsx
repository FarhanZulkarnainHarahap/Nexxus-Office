"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, ChevronDown, ListPlus, MessageSquare, Paperclip } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Panel } from "@/components/ui/panel";
import { Avatar } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { qk, useConversations, useCreateTask, useEmployees, useMessages } from "@/services/queries";
import { useChatStreams } from "@/stores/chat";
import { useUI } from "@/stores/ui";
import type { Conversation } from "@/types/api";
import { issueCommand } from "@/services/commands";

const QUICK = ["Give me a status update", "What do you need from me?", "Plan the next steps"];

export function AICommandPanel() {
  const { data: employees } = useEmployees();
  const selectedEmployee = useUI((s) => s.selectedEmployeeId);
  const selectEmployee = useUI((s) => s.selectEmployee);
  const employeeId = selectedEmployee ?? employees?.[0]?.id ?? "";
  const [mode, setMode] = useState<"chat" | "task">("chat");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const qc = useQueryClient();
  const { data: conversations } = useConversations();
  const createTask = useCreateTask();
  const listRef = useRef<HTMLDivElement>(null);

  const employee = employees?.find((e) => e.id === employeeId);
  const conversation = conversations?.find((c) => c.employeeId === employeeId);
  const { data: messages } = useMessages(conversation?.id);
  const streams = useChatStreams((s) => s.streams);
  const live = useMemo(() => Object.values(streams).filter((s) => s.conversationId === conversation?.id), [streams, conversation?.id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, live]);

  async function send(content: string) {
    if (!content.trim() || !employeeId || sending) return;
    setError(null);
    setSending(true);
    try {
      // deterministic company command first ("Semua karyawan datang ke kantor", "Start the meeting", …)
      const cmd = await issueCommand({ text: content, source: "ai-command" });
      if (cmd.recognized) {
        const c = cmd.command;
        const nav = c.employees.filter((r) => r.status === "NAVIGATING").length;
        const blocked = c.employees.filter((r) => r.status === "BLOCKED");
        setNotice(`Command ${c.action.replace(/_/g, " ")}: ${nav} on the way${blocked.length ? `, ${blocked.length} blocked (${blocked[0]!.reason})` : ""}${c.status === "COMPLETED" ? " — done" : ""}. Track it in Group Chat.`);
        await qc.invalidateQueries({ queryKey: ["commands"] });
        setText("");
        return;
      }
      setNotice(null);
      if (mode === "task") {
        await createTask.mutateAsync({ title: content.slice(0, 200), description: content, assigneeId: employeeId, autoStart: true, idempotencyKey: crypto.randomUUID() });
      } else {
        let convo = conversation;
        if (!convo) {
          convo = await api<Conversation>("/conversations", { method: "POST", body: { employeeId } });
          await qc.invalidateQueries({ queryKey: qk.conversations });
        }
        await api(`/conversations/${convo.id}/messages`, { method: "POST", body: { content } });
        await qc.invalidateQueries({ queryKey: qk.messages(convo.id) });
      }
      setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  const recent = (messages ?? []).slice(-6);

  return (
    <Panel
      delay={0.25}
      title="AI Command"
      actions={
        <div className="relative flex items-center gap-1.5">
          {employee && <Avatar name={employee.name} src={employee.avatarUrl} color={employee.accentColor} size={18} />}
          <select
            aria-label="Employee"
            value={employeeId}
            onChange={(e) => selectEmployee(e.target.value)}
            className="max-w-[130px] appearance-none truncate bg-transparent pr-4 text-[11.5px] font-medium text-muted outline-none hover:text-fg"
          >
            {employees?.map((e) => (
              <option key={e.id} value={e.id} className="bg-card">
                {e.name} — {e.role.title}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 size-3 text-subtle" />
        </div>
      }
      bodyClassName="flex flex-col px-3 pb-3 gap-2"
    >
      <div ref={listRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {recent.length === 0 && live.length === 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {QUICK.map((q) => (
              <button key={q} onClick={() => setText(q)} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/50 hover:text-fg">
                {q}
              </button>
            ))}
          </div>
        )}
        {recent.map((m) => (
          <div key={m.id} className={cn("max-w-[92%] rounded-lg px-2.5 py-1.5 text-[11.5px] leading-snug whitespace-pre-wrap", m.role === "user" ? "ml-auto bg-primary/25 text-fg" : m.role === "system" ? "bg-danger/10 text-danger" : "bg-surface text-fg/90")}>
            <span className="line-clamp-4">{m.content}</span>
          </div>
        ))}
        {live.map((s, i) => (
          <div key={i} className="max-w-[92%] rounded-lg bg-surface px-2.5 py-1.5 text-[11.5px] leading-snug text-fg/90">
            <span className="line-clamp-4">{s.text}</span>
            <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-accent align-middle" />
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="flex items-center gap-1.5 rounded-xl border border-line bg-bg/60 p-1.5 focus-within:border-accent/50"
      >
        <button
          type="button"
          onClick={() => setMode(mode === "chat" ? "task" : "chat")}
          title={mode === "chat" ? "Mode: chat (click to send as a task)" : "Mode: task (click to switch to chat)"}
          className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors", mode === "task" ? "bg-primary/25 text-accent" : "text-subtle hover:text-fg")}
        >
          {mode === "chat" ? <MessageSquare className="size-3.5" /> : <ListPlus className="size-3.5" />}
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={mode === "chat" ? "Give a command…" : "Describe a task to run…"}
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg outline-none placeholder:text-subtle"
          maxLength={8000}
        />
        <button type="button" disabled title="File attachments are not available yet" className="flex size-7 items-center justify-center text-subtle opacity-40">
          <Paperclip className="size-3.5" />
        </button>
        <Button type="submit" variant="primary" size="icon-sm" disabled={!text.trim() || sending} aria-label="Send">
          <ArrowUp className="size-4" />
        </Button>
      </form>
      {error && <p className="-mt-1 text-[11px] text-danger">{error}</p>}
      {notice && <p className="-mt-1 text-[11px] text-accent">{notice}</p>}
    </Panel>
  );
}
