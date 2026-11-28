import { create } from "zustand";

/** Transient streaming buffers for in-flight assistant replies (persisted messages live in TanStack Query). */
type ChatStreams = {
  streams: Record<string, { conversationId: string; text: string }>;
  append: (streamId: string, conversationId: string, delta: string) => void;
  finish: (streamId: string) => void;
};

export const useChatStreams = create<ChatStreams>((set) => ({
  streams: {},
  append: (streamId, conversationId, delta) =>
    set((s) => ({ streams: { ...s.streams, [streamId]: { conversationId, text: (s.streams[streamId]?.text ?? "") + delta } } })),
  finish: (streamId) =>
    set((s) => {
      const next = { ...s.streams };
      delete next[streamId];
      return { streams: next };
    }),
}));
