import type { AuthPort, ClockPort, IsoDateTime, List, ListItem, ListShare, LocalStorePort, NetworkPort, RemoteSyncPort, SyncMeta, SyncPayload, SyncResult, Ulid } from "@atodolist/core";
import { db } from "./db";
import { createSupabaseClient } from "./supabase";

export const clockPort: ClockPort = {
  nowIso() {
    return new Date().toISOString();
  }
};

export function createNetworkPort(): NetworkPort {
  return {
    isOnline() {
      return navigator.onLine;
    },
    onOnline(cb) {
      window.addEventListener("online", cb);
      return () => window.removeEventListener("online", cb);
    }
  };
}

export function createAuthPort(supabase = createSupabaseClient()): AuthPort {
  return {
    async getUserId() {
      const { data } = await supabase.auth.getUser();
      return data.user?.id ?? null;
    },
    async getAccessToken() {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },
    onAuthStateChanged(cb) {
      const { data } = supabase.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    }
  };
}

export function createRemoteSyncPort(supabase = createSupabaseClient()): RemoteSyncPort {
  return {
    async sync(payload: SyncPayload, accessToken: string) {
      const { data, error } = await supabase.functions.invoke<SyncResult>("sync", {
        body: payload,
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error("No sync data");
      return data;
    },
    async shareList(params: { listId: Ulid; email: string; role: "editor" }, accessToken: string) {
      const { error } = await supabase.functions.invoke("share_list", {
        body: { list_id: params.listId, email: params.email, role: params.role },
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (error) throw new Error(error.message);
    },
    async revokeShare(params: { listId: Ulid; userId: string }, accessToken: string) {
      const { error } = await supabase.functions.invoke("revoke_share", {
        body: { list_id: params.listId, user_id: params.userId },
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (error) throw new Error(error.message);
    }
  };
}

export const localStorePort: LocalStorePort = {
  async getSyncMeta() {
    const row = await db.meta.get("meta");
    return { last_synced_at: row?.last_synced_at ?? null };
  },
  async setSyncMeta(meta: SyncMeta) {
    await db.meta.put({ id: "meta", ...meta });
  },

  async getListsChangedSince(since: IsoDateTime | null) {
    if (!since) return await db.lists.toArray();
    return await db.lists.where("updated_at").above(since).toArray();
  },
  async getItemsChangedSince(since: IsoDateTime | null) {
    if (!since) return await db.items.toArray();
    return await db.items.where("updated_at").above(since).toArray();
  },

  async upsertLists(rows: List[]) {
    await db.lists.bulkPut(rows);
  },
  async upsertItems(rows: ListItem[]) {
    await db.items.bulkPut(rows);
  },
  async replaceSharesForLists(listIds: Ulid[], shares: ListShare[]) {
    if (listIds.length === 0) return;
    await db.transaction("rw", db.shares, async () => {
      await db.shares.where("list_id").anyOf(listIds as string[]).delete();
      await db.shares.bulkPut(shares.filter((s) => listIds.includes(s.list_id)));
    });
  },

  async getVisibleListsForUser(userId: string) {
    const owned = await db.lists.where("owner_id").equals(userId).toArray();
    const sharedIds = (await db.shares.where("user_id").equals(userId).toArray()).map((s) => s.list_id);
    const sharedLists = sharedIds.length ? await db.lists.where("id").anyOf(sharedIds).toArray() : [];
    const all = [...owned, ...sharedLists].filter((l) => !l.deleted_at);
    const byId = new Map(all.map((l) => [l.id, l] as const));
    return Array.from(byId.values()).sort((a, b) => a.title.localeCompare(b.title));
  },

  async getItemsForList(listId: Ulid) {
    const rows = await db.items.where("list_id").equals(listId).toArray();
    return rows.filter((i) => !i.deleted_at).sort((a, b) => a.position - b.position);
  },

  async getExpiringItems(range: { fromInclusive: IsoDateTime; toExclusive: IsoDateTime }, userId: string) {
    const lists = await localStorePort.getVisibleListsForUser(userId);
    const listIds = lists.map((l) => l.id);
    if (listIds.length === 0) return [];
    const rows = await db.items
      .where("list_id")
      .anyOf(listIds)
      .and((i) => !!i.deadline_at && i.deadline_at >= range.fromInclusive && i.deadline_at < range.toExclusive && !i.deleted_at)
      .toArray();
    return rows.sort((a, b) => (a.deadline_at ?? "").localeCompare(b.deadline_at ?? ""));
  }
};

