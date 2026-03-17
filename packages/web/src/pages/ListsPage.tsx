import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import type { List, ListItem } from "@atodolist/core";
import { localStorePort } from "../app/ports";
import { supabase, syncEngine, usecases, useApp } from "../app/appContext";

function groupKey(item: ListItem): string {
  if (!item.deadline_at) return "No deadline";
  return format(new Date(item.deadline_at), "d MMM, EEE");
}

function timeLabel(item: ListItem): string | null {
  if (!item.deadline_at) return null;
  return format(new Date(item.deadline_at), "HH:mm");
}

function iconFor(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("dentist") || t.includes("doctor")) return "D";
  if (t.includes("groc") || t.includes("shop")) return "G";
  if (t.includes("yoga")) return "Y";
  if (t.includes("class") || t.includes("math")) return "C";
  return "•";
}

export function ListsPage() {
  const { userId } = useApp();
  const [lists, setLists] = useState<List[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!userId) return;
    const l = await localStorePort.getVisibleListsForUser(userId);
    setLists(l);
    const nextActive = activeListId ?? l[0]?.id ?? null;
    setActiveListId(nextActive);
    if (nextActive) setItems(await localStorePort.getItemsForList(nextActive));
  }

  useEffect(() => {
    load();
  }, [userId]);

  useEffect(() => {
    if (!activeListId) return;
    localStorePort.getItemsForList(activeListId).then(setItems);
  }, [activeListId]);

  async function doSync() {
    setBusy(true);
    try {
      await syncEngine.syncNow();
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function addList() {
    const title = window.prompt("List name");
    if (!title?.trim()) return;
    await usecases.createList(title.trim());
    await load();
  }

  async function addItem() {
    if (!activeListId) return;
    const title = window.prompt("Item title");
    if (!title?.trim()) return;
    const deadlineStr = window.prompt("Optional deadline (YYYY-MM-DD HH:mm), leave blank for none");
    let deadline_at: string | null = null;
    if (deadlineStr?.trim()) {
      const iso = new Date(deadlineStr.replace(" ", "T")).toISOString();
      deadline_at = iso;
    }
    await usecases.createItem({ listId: activeListId, title: title.trim(), deadline_at });
    setItems(await localStorePort.getItemsForList(activeListId));
  }

  async function toggle(item: ListItem) {
    await usecases.toggleItem(item.id, item.list_id);
    setItems(await localStorePort.getItemsForList(item.list_id));
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  const activeList = lists.find((l) => l.id === activeListId) ?? null;
  const grouped = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const it of items) {
      const key = groupKey(it);
      const arr = map.get(key) ?? [];
      arr.push(it);
      map.set(key, arr);
    }
    const keys = Array.from(map.keys());
    keys.sort((a, b) => {
      if (a === "No deadline") return 1;
      if (b === "No deadline") return -1;
      return a.localeCompare(b);
    });
    return keys.map((k) => [k, map.get(k)!] as const);
  }, [items]);

  return (
    <div className="appShell">
      <div className="topBar">
        <div className="title">{activeList?.title ?? "Lists"}</div>
        <div className="actions">
          <button className="btn" onClick={doSync} disabled={busy}>
            {busy ? "Sync…" : "Sync"}
          </button>
          <button className="btn" onClick={addList}>
            Edit
          </button>
          <button className="btn btnPrimary" onClick={addItem} disabled={!activeListId}>
            Add
          </button>
        </div>
      </div>

      {grouped.map(([label, group]) => (
        <div key={label}>
          <div className="sectionLabel">{label}</div>
          {group
            .slice()
            .sort((a, b) => (a.deadline_at ?? "").localeCompare(b.deadline_at ?? ""))
            .map((it) => (
              <div className="card" key={it.id} onClick={() => toggle(it)} role="button" tabIndex={0}>
                <div className="cardLeft">
                  <div className="iconBubble">{iconFor(it.title)}</div>
                  <div style={{ minWidth: 0 }}>
                    <div className="cardTitle" style={{ textDecoration: it.completed ? "line-through" : "none", opacity: it.completed ? 0.6 : 1 }}>
                      {it.title}
                    </div>
                    <div className="cardSub">{timeLabel(it) ?? (it.completed ? "Completed" : "Tap to toggle")}</div>
                  </div>
                </div>
                <div className="chev">›</div>
              </div>
            ))}
        </div>
      ))}

      <div className="bottomTabs">
        <button className={`tab ${window.location.pathname === "/expiring" ? "" : "tabActive"}`} onClick={() => (window.location.href = "/")}>
          Lists
        </button>
        <button className={`tab ${window.location.pathname === "/expiring" ? "tabActive" : ""}`} onClick={() => (window.location.href = "/expiring")}>
          Expiring
        </button>
        <button className="tab" onClick={logout}>
          Logout
        </button>
      </div>

      <div className="bottomTabs" style={{ marginTop: 10 }}>
        {lists.slice(0, 3).map((l) => (
          <button key={l.id} className={`tab ${l.id === activeListId ? "tabActive" : ""}`} onClick={() => setActiveListId(l.id)}>
            {l.title}
          </button>
        ))}
      </div>
    </div>
  );
}

