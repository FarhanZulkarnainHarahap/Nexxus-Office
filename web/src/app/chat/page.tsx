"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, CornerUpLeft, Paperclip, Pin, Search, X } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { CommandCard } from "@/components/commands/command-card";
import { QuickActions } from "@/components/commands/quick-actions";
import { api } from "@/lib/api";
import { cn, timeAgo } from "@/lib/utils";
import { postGroupMessage, useCommands, useGroupMessages, useGroups, useWorldClock, type GroupMessage } from "@/services/commands";
import { useMe } from "@/services/queries";
import { useGroupRead } from "@/stores/group-read";
import { Uploader } from "@/components/app/uploader";
import { ArtifactCard } from "@/components/chat/artifact-card";
import type { FileItem } from "@/services/queries";

const SHIFT_LABEL = { "working-hours": "Working hours", "off-duty": "Off duty", overtime: "Overtime (recalled)", "ended-by-ceo": "Day ended by CEO" } as const;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default function GroupChatPage() {
  const { data: groups, isLoading } = useGroups();
  const [picked, setPicked] = useState<string | null>(null);
  const groupId = picked ?? groups?.[0]?.id;
  const group = groups?.find((g) => g.id === groupId);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const { data: messages } = useGroupMessages(groupId, search || undefined);
  const { data: commands } = useCommands();
  const { data: clock } = useWorldClock();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const lastRead = useGroupRead((s) => s.lastRead);
  const markRead = useGroupRead((s) => s.markRead);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<GroupMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<FileItem[]>([]);
  const [showUploader, setShowUploader] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages]);
  const cmdById = useMemo(() => new Map((commands ?? []).map((c) => [c.id, c])), [commands]);
  const pinned = (messages ?? []).filter((m) => m.pinned);
  const latest = messages?.at(-1)?.createdAt;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    if (groupId && latest) markRead(groupId, latest);
  }, [groupId, latest, markRead]);

  async function send() {
    if (!groupId || (!text.trim() && !attachments.length) || sending) return;
    setSending(true);
    setError(null);
    try {
      await postGroupMessage(groupId, text.trim(), replyTo?.id, attachments.map(file => file.id));
      setText("");
      setReplyTo(null);
      setAttachments([]);
      setShowUploader(false);
      await Promise.all([qc.invalidateQueries({ queryKey: ["group-messages", groupId] }), qc.invalidateQueries({ queryKey: ["commands"] }), qc.invalidateQueries({ queryKey: ["groups"] })]);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to send"); } finally { setSending(false); }
  }
  const togglePin = async (m: GroupMessage) => {
    await api(`/chat/groups/${m.groupId}/messages/${m.id}/pin`, { method: "POST", body: {} });
    await qc.invalidateQueries({ queryKey: ["group-messages", m.groupId] });
  };
  const mention = (name: string) => setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}@${name.split(" ")[0]} `);

  return (
    <AppShell
      title="Group Chat"
      subtitle={clock ? `${hhmm(clock.simulatedMinute)} ${clock.timezone} · ${SHIFT_LABEL[clock.shift]} · ${clock.schedule.start}–${clock.schedule.end}` : undefined}
    >
      {isLoading && <Skeleton className="h-80" />}
      {groups && (
        <div className="grid h-[calc(100vh-150px)] min-h-[480px] gap-3 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
          {/* groups */}
          <ul className="space-y-1 overflow-y-auto" aria-label="Groups">
            {groups.map((g) => {
              const unread = g.lastMessage && (!lastRead[g.id] || g.lastMessage.createdAt > lastRead[g.id]!) && g.id !== groupId;
              return (
                <li key={g.id}>
                  <button type="button" onClick={() => { setPicked(g.id); setSearch(""); setQ(""); setReplyTo(null); }} className={cn("w-full rounded-lg border px-2.5 py-2 text-left", g.id === groupId ? "border-accent/50 bg-primary/10" : "border-line/50 bg-card/40 hover:bg-card")}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[12.5px] font-medium">{g.name}</span>
                      {unread && <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="unread" />}
                    </div>
                    <p className="truncate text-[11px] text-subtle">{g.lastMessage ? g.lastMessage.content : `${g.members.length} members`}</p>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* conversation */}
          <section className="flex min-h-0 flex-col rounded-xl border border-line bg-card/40">
            <header className="flex items-center gap-2 border-b border-line px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{group?.name}</p>
                <div className="flex -space-x-1.5 pt-0.5">
                  {group?.members.slice(0, 12).map((m) => (
                    <button key={m.employeeId} type="button" title={`Mention ${m.employee.name}`} onClick={() => mention(m.employee.name)}>
                      <Avatar name={m.employee.name} src={m.employee.avatarUrl} color={m.employee.accentColor} size={20} />
                    </button>
                  ))}
                </div>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} className="flex items-center gap-1">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages" className="h-7 w-40 text-[12px]" />
                <Button size="icon-sm" variant="ghost" type="submit" aria-label="Search"><Search className="size-3.5" /></Button>
                {search && <Button size="icon-sm" variant="ghost" type="button" aria-label="Clear search" onClick={() => { setSearch(""); setQ(""); }}><X className="size-3.5" /></Button>}
              </form>
            </header>
            {pinned.length > 0 && (
              <div className="border-b border-line bg-primary/5 px-3 py-1.5 text-[11.5px]">
                {pinned.slice(-2).map((m) => <p key={m.id} className="truncate"><Pin className="mr-1 inline size-3" />{m.content}</p>)}
              </div>
            )}
            <div ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
              {messages && !messages.length && <Empty>{search ? "No messages match." : "No messages yet. Try “Semua karyawan datang ke kantor sekarang”."}</Empty>}
              {messages?.map((m) => {
                const reply = m.replyToId ? byId.get(m.replyToId) : null;
                const cmd = m.commandId ? cmdById.get(m.commandId) : null;
                const author = m.employee?.name ?? (m.authorKind === "user" ? (me?.user.name ?? "You") : "System");
                return (
                  <div key={m.id} className="group flex gap-2" data-testid="group-message">
                    <Avatar name={author} src={m.employee?.avatarUrl ?? null} color={m.employee?.accentColor} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-[12.5px] font-medium">{author}</span>
                        {m.employee && <span className="text-subtle">{m.employee.role.title}</span>}
                        {m.authorKind === "user" && <Badge tone="primary">CEO</Badge>}
                        {m.automated && <Badge>automated</Badge>}
                        {m.authorKind === "employee" && !m.automated && <Badge tone="success">AI reply</Badge>}
                        <span className="text-subtle">{timeAgo(m.createdAt)}</span>
                        <span className="ml-auto hidden gap-1 group-hover:flex">
                          <button type="button" aria-label="Reply" onClick={() => setReplyTo(m)}><CornerUpLeft className="size-3.5 text-subtle hover:text-fg" /></button>
                          <button type="button" aria-label={m.pinned ? "Unpin" : "Pin"} onClick={() => togglePin(m)}><Pin className={cn("size-3.5 hover:text-fg", m.pinned ? "text-accent" : "text-subtle")} /></button>
                        </span>
                      </div>
                      {reply && <p className="mt-0.5 truncate border-l-2 border-line pl-2 text-[11px] text-subtle">↪ {reply.content}</p>}
                      <p className="mt-0.5 text-[13px] whitespace-pre-wrap">{m.content}</p>
                      {m.attachments?.map(attachment => <ArtifactCard key={attachment.id} file={attachment.file} />)}
                      {cmd && <div className="mt-1.5 max-w-md"><CommandCard command={cmd} /></div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="border-t border-line p-2">
              {replyTo && (
                <div className="mb-1 flex items-center gap-2 text-[11px] text-subtle">
                  <CornerUpLeft className="size-3" /><span className="truncate">Replying to: {replyTo.content}</span>
                  <button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X className="size-3" /></button>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setShowUploader(value => !value)} title="Attach files" className="flex size-7 items-center justify-center text-subtle hover:text-fg"><Paperclip className="size-3.5" /></button>
                <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${group?.name ?? ""} — commands like “Semua kembali ke meja kerja” are executed`} className="flex-1" aria-label="Message" />
                <Button type="submit" variant="primary" size="icon-sm" disabled={(!text.trim() && !attachments.length) || sending} aria-label="Send"><ArrowUp className="size-4" /></Button>
              </div>
              {showUploader && <div className="mt-2"><Uploader compact onFiles={files => setAttachments(current => [...current, ...files].slice(0, 10))} /></div>}
              {attachments.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{attachments.map(file => <span key={file.id} className="inline-flex max-w-full items-center gap-1 rounded bg-surface px-2 py-1 text-[10px]"><span className="truncate">{file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments(current => current.filter(item => item.id !== file.id))}><X className="size-3" /></button></span>)}</div>}
              {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
            </form>
          </section>

          {/* recall + live command tracker */}
          <aside className="min-h-0 space-y-3 overflow-y-auto">
            <div className="rounded-xl border border-line bg-card/40 p-2.5">
              <p className="mb-2 text-[12px] font-semibold">Recall — {group?.kind === "company" ? "whole company" : group?.name}</p>
              <QuickActions employeeIds={group?.kind === "company" ? undefined : group?.members.map((m) => m.employeeId)} />
            </div>
            <div className="space-y-2">
              <p className="text-[12px] font-semibold">Recent commands</p>
              {!commands?.length && <p className="text-[11.5px] text-subtle">No commands yet.</p>}
              {commands?.slice(0, 6).map((c) => <CommandCard key={c.id} command={c} />)}
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
