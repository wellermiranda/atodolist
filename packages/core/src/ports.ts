import type { IsoDateTime, List, ListItem, ListShare, SyncMeta, SyncPayload, SyncResult, Ulid } from "./types.js";

export type Unsubscribe = () => void;

export type AuthPort = {
  getUserId(): Promise<string | null>;
  getAccessToken(): Promise<string | null>;
  onAuthStateChanged?(cb: () => void): Unsubscribe;
};

export type RemoteSyncPort = {
  sync(payload: SyncPayload, accessToken: string): Promise<SyncResult>;
  shareList(params: { listId: Ulid; email: string; role: "editor" }, accessToken: string): Promise<void>;
  revokeShare(params: { listId: Ulid; userId: string }, accessToken: string): Promise<void>;
};

export type LocalStorePort = {
  getSyncMeta(): Promise<SyncMeta>;
  setSyncMeta(meta: SyncMeta): Promise<void>;

  getListsChangedSince(since: IsoDateTime | null): Promise<List[]>;
  getItemsChangedSince(since: IsoDateTime | null): Promise<ListItem[]>;

  upsertLists(rows: List[]): Promise<void>;
  upsertItems(rows: ListItem[]): Promise<void>;
  replaceSharesForLists(listIds: Ulid[], shares: ListShare[]): Promise<void>;

  // UI queries
  getVisibleListsForUser(userId: string): Promise<List[]>;
  getItemsForList(listId: Ulid): Promise<ListItem[]>;
  getExpiringItems(range: { fromInclusive: IsoDateTime; toExclusive: IsoDateTime }, userId: string): Promise<ListItem[]>;
};

export type NetworkPort = {
  isOnline(): boolean;
  onOnline(cb: () => void): Unsubscribe;
};

export type ClockPort = {
  nowIso(): IsoDateTime;
};

