import type { AuthPort, ClockPort, LocalStorePort, NetworkPort, RemoteSyncPort } from "./ports.js";
import type { SyncPayload, SyncResult } from "./types.js";

export type SyncEngine = {
  syncNow(): Promise<SyncResult | null>;
};

export function createSyncEngine(deps: {
  auth: AuthPort;
  remote: RemoteSyncPort;
  local: LocalStorePort;
  network: NetworkPort;
  clock: ClockPort;
}): SyncEngine {
  const { auth, remote, local, network } = deps;

  return {
    async syncNow() {
      if (!network.isOnline()) return null;

      const accessToken = await auth.getAccessToken();
      const userId = await auth.getUserId();
      if (!accessToken || !userId) return null;

      const meta = await local.getSyncMeta();
      const lists = await local.getListsChangedSince(meta.last_synced_at);
      const items = await local.getItemsChangedSince(meta.last_synced_at);

      const payload: SyncPayload = {
        last_synced_at: meta.last_synced_at,
        lists,
        list_items: items
      };

      const result = await remote.sync(payload, accessToken);

      await local.upsertLists(result.lists);
      await local.upsertItems(result.list_items);

      const listIds = Array.from(new Set(result.lists.map((l) => l.id)));
      await local.replaceSharesForLists(listIds, result.list_shares);

      await local.setSyncMeta({ last_synced_at: result.last_synced_at });

      return result;
    }
  };
}

