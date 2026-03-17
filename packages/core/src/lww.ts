import type { List, ListItem } from "./types.js";

function newer(aUpdatedAt: string, bUpdatedAt: string): boolean {
  return new Date(aUpdatedAt).getTime() >= new Date(bUpdatedAt).getTime();
}

export function mergeListLww(local: List | undefined, incoming: List): List {
  if (!local) return incoming;
  return newer(incoming.updated_at, local.updated_at) ? incoming : local;
}

export function mergeItemLww(local: ListItem | undefined, incoming: ListItem): ListItem {
  if (!local) return incoming;
  return newer(incoming.updated_at, local.updated_at) ? incoming : local;
}

