import type { AuthPort, ClockPort, LocalStorePort, RemoteSyncPort } from "./ports.js";
import { ulid } from "./ids.js";
import type { IsoDateTime, List, ListItem, Ulid } from "./types.js";

export type UseCases = {
  createList(title: string): Promise<List>;
  renameList(listId: Ulid, title: string): Promise<void>;
  createItem(params: { listId: Ulid; title: string; deadline_at: IsoDateTime | null }): Promise<ListItem>;
  toggleItem(itemId: Ulid, listId: Ulid): Promise<void>;
  setItemDeadline(itemId: Ulid, listId: Ulid, deadline_at: IsoDateTime | null): Promise<void>;
  reorderItems(listId: Ulid, orderedItemIds: Ulid[]): Promise<void>;
  shareList(listId: Ulid, email: string): Promise<void>;
  revokeShare(listId: Ulid, userId: string): Promise<void>;
};

export function createUseCases(deps: {
  auth: AuthPort;
  local: LocalStorePort;
  remote: RemoteSyncPort;
  clock: ClockPort;
}): UseCases {
  const { auth, local, remote, clock } = deps;

  async function requireUserId() {
    const userId = await auth.getUserId();
    if (!userId) throw new Error("Not authenticated");
    return userId;
  }

  return {
    async createList(title: string) {
      const userId = await requireUserId();
      const now = clock.nowIso();
      const row: List = {
        id: ulid(),
        owner_id: userId,
        title,
        created_at: now,
        updated_at: now,
        deleted_at: null
      };
      await local.upsertLists([row]);
      return row;
    },

    async renameList(listId: Ulid, title: string) {
      const userId = await requireUserId();
      const now = clock.nowIso();
      const lists = await local.getVisibleListsForUser(userId);
      const existing = lists.find((l) => l.id === listId);
      if (!existing) throw new Error("List not found");
      await local.upsertLists([{ ...existing, title, updated_at: now }]);
    },

    async createItem({ listId, title, deadline_at }: { listId: Ulid; title: string; deadline_at: IsoDateTime | null }) {
      await requireUserId();
      const now = clock.nowIso();
      const current = await local.getItemsForList(listId);
      const maxPos = current.reduce((m, it) => Math.max(m, it.position), 0);
      const row: ListItem = {
        id: ulid(),
        list_id: listId,
        title,
        position: maxPos + 1,
        completed: false,
        deadline_at,
        created_at: now,
        updated_at: now,
        deleted_at: null
      };
      await local.upsertItems([row]);
      return row;
    },

    async toggleItem(itemId: Ulid, listId: Ulid) {
      await requireUserId();
      const now = clock.nowIso();
      const items = await local.getItemsForList(listId);
      const existing = items.find((i) => i.id === itemId);
      if (!existing) throw new Error("Item not found");
      await local.upsertItems([{ ...existing, completed: !existing.completed, updated_at: now }]);
    },

    async setItemDeadline(itemId: Ulid, listId: Ulid, deadline_at: IsoDateTime | null) {
      await requireUserId();
      const now = clock.nowIso();
      const items = await local.getItemsForList(listId);
      const existing = items.find((i) => i.id === itemId);
      if (!existing) throw new Error("Item not found");
      await local.upsertItems([{ ...existing, deadline_at, updated_at: now }]);
    },

    async reorderItems(listId: Ulid, orderedItemIds: Ulid[]) {
      await requireUserId();
      const now = clock.nowIso();
      const items = await local.getItemsForList(listId);
      const byId = new Map(items.map((i) => [i.id, i] as const));
      const next: ListItem[] = [];
      orderedItemIds.forEach((id, idx) => {
        const item = byId.get(id);
        if (item) next.push({ ...item, position: idx + 1, updated_at: now });
      });
      await local.upsertItems(next);
    },

    async shareList(listId: Ulid, email: string) {
      const accessToken = await auth.getAccessToken();
      if (!accessToken) throw new Error("Not authenticated");
      await remote.shareList({ listId, email, role: "editor" }, accessToken);
    },

    async revokeShare(listId: Ulid, userId: string) {
      const accessToken = await auth.getAccessToken();
      if (!accessToken) throw new Error("Not authenticated");
      await remote.revokeShare({ listId, userId }, accessToken);
    }
  };
}

