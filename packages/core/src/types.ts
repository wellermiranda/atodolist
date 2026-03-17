export type { Ulid } from "./ids.js";
import type { Ulid } from "./ids.js";

export type IsoDateTime = string; // ISO 8601, e.g. 2026-03-17T12:34:56.789Z

export type List = {
  id: Ulid;
  owner_id: string; // auth.users.id (uuid)
  title: string;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
  deleted_at: IsoDateTime | null;
};

export type ListItem = {
  id: Ulid;
  list_id: Ulid;
  title: string;
  position: number;
  completed: boolean;
  deadline_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
  deleted_at: IsoDateTime | null;
};

export type ListShareRole = "editor";

export type ListShare = {
  list_id: Ulid;
  user_id: string; // auth.users.id (uuid)
  role: ListShareRole;
  created_at: IsoDateTime;
};

export type SyncMeta = {
  last_synced_at: IsoDateTime | null;
};

export type SyncPayload = {
  last_synced_at: IsoDateTime | null;
  lists: List[];
  list_items: ListItem[];
  list_shares?: ListShare[]; // optional: usually server-driven
};

export type SyncResult = {
  last_synced_at: IsoDateTime; // server assigned
  lists: List[];
  list_items: ListItem[];
  list_shares: ListShare[];
};

