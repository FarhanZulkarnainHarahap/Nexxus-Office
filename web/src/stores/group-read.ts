import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Per-group "last read" timestamps (local to this browser) for unread counts in Group Chat. */
export const useGroupRead = create<{ lastRead: Record<string, string>; markRead: (groupId: string, at: string) => void }>()(
  persist((set) => ({ lastRead: {}, markRead: (groupId, at) => set((s) => (s.lastRead[groupId] && s.lastRead[groupId]! >= at ? s : { lastRead: { ...s.lastRead, [groupId]: at } })) }), { name: "nexxus-group-read" }),
);
