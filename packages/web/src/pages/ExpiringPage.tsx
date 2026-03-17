import { useEffect, useMemo, useState } from "react";
import { addDays, format, startOfDay } from "date-fns";
import type { ListItem } from "@atodolist/core";
import { localStorePort } from "../app/ports";
import { syncEngine, useApp } from "../app/appContext";

type RangeKey = "day" | "week" | "month";

function groupKey(item: ListItem): string {
  if (!item.deadline_at) return "No deadline";
  return format(new Date(item.deadline_at), "d MMM, EEE");
}

function timeLabel(item: ListItem): string | null {
  if (!item.deadline_at) return null;
  return format(new Date(item.deadline_at), "HH:mm");
}

export function ExpiringPage() {
  const { userId } = useApp();
  const [range, setRange] = useState<RangeKey>("day");
  const [items, setItems] = useState<ListItem[]>([]);

  const bounds = useMemo(() => {
    const from = startOfDay(new Date());
    const days = range === "day" ? 1 : range === "week" ? 7 : 30;
    const to = addDays(from, days);
    return { fromInclusive: from.toISOString(), toExclusive: to.toISOString() };
  }, [range]);

  async function load() {
    if (!userId) return;
    setItems(await localStorePort.getExpiringItems(bounds, userId));
  }

  useEffect(() => {
    load();
  }, [userId, bounds.fromInclusive, bounds.toExclusive]);

  const grouped = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const it of items) {
      const key = groupKey(it);
      const arr = map.get(key) ?? [];
      arr.push(it);
      map.set(key, arr);
    }
    const keys = Array.from(map.keys());
    keys.sort((a, b) => a.localeCompare(b));
    return keys.map((k) => [k, map.get(k)!] as const);
  }, [items]);

  return (
    <div className="appShell">
      <div className="topBar">
        <div className="title">Expiring</div>
        <div className="actions">
          <button className="btn" onClick={() => syncEngine.syncNow().then(load).catch(() => {})}>
            Sync
          </button>
        </div>
      </div>

      <div className="segmented">
        <button className={`segBtn ${range === "day" ? "segActive" : ""}`} onClick={() => setRange("day")}>
          Today
        </button>
        <button className={`segBtn ${range === "week" ? "segActive" : ""}`} onClick={() => setRange("week")}>
          Week
        </button>
        <button className={`segBtn ${range === "month" ? "segActive" : ""}`} onClick={() => setRange("month")}>
          Month
        </button>
      </div>

      {grouped.map(([label, group]) => (
        <div key={label}>
          <div className="sectionLabel">{label}</div>
          {group.map((it) => (
            <div className="card" key={it.id}>
              <div className="cardLeft">
                <div className="iconBubble">⏳</div>
                <div style={{ minWidth: 0 }}>
                  <div className="cardTitle">{it.title}</div>
                  <div className="cardSub">{timeLabel(it) ?? ""}</div>
                </div>
              </div>
              <div className="chev">›</div>
            </div>
          ))}
        </div>
      ))}

      <div className="bottomTabs">
        <button className="tab" onClick={() => (window.location.href = "/")}>
          Lists
        </button>
        <button className="tab tabActive" onClick={() => (window.location.href = "/expiring")}>
          Expiring
        </button>
      </div>
    </div>
  );
}

