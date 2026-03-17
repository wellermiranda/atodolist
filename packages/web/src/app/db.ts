import Dexie, { type Table } from "dexie";
import type { List, ListItem, ListShare, SyncMeta } from "@atodolist/core";

export class TodoDb extends Dexie {
  lists!: Table<List, string>;
  items!: Table<ListItem, string>;
  shares!: Table<ListShare, [string, string]>;
  meta!: Table<SyncMeta & { id: "meta" }, "meta">;

  constructor() {
    super("atodolist");
    this.version(1).stores({
      lists: "id, owner_id, updated_at, deleted_at",
      items: "id, list_id, updated_at, deadline_at, deleted_at, position",
      shares: "[list_id+user_id], list_id, user_id",
      meta: "id"
    });
  }
}

export const db = new TodoDb();

