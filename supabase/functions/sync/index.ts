import { createAuthedClient } from "../_shared/supabaseClient.ts";

type Iso = string;

type ListRow = {
  id: string;
  owner_id: string;
  title: string;
  created_at: Iso;
  updated_at: Iso;
  deleted_at: Iso | null;
};

type ItemRow = {
  id: string;
  list_id: string;
  title: string;
  position: number;
  completed: boolean;
  deadline_at: Iso | null;
  created_at: Iso;
  updated_at: Iso;
  deleted_at: Iso | null;
};

type ShareRow = {
  list_id: string;
  user_id: string;
  role: "editor";
  created_at: Iso;
};

type SyncPayload = {
  last_synced_at: Iso | null;
  lists: ListRow[];
  list_items: ItemRow[];
};

type SyncResult = {
  last_synced_at: Iso;
  lists: ListRow[];
  list_items: ItemRow[];
  list_shares: ShareRow[];
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

async function upsertIgnoreDuplicates<T extends { id: string }>(
  supabase: ReturnType<typeof createAuthedClient>,
  table: string,
  rows: T[]
) {
  if (rows.length === 0) return;
  const { error } = await supabase.from(table).upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`${table} insert failed: ${error.message}`);
}

async function conditionalUpdateByUpdatedAt<T extends { id: string; updated_at: string }>(
  supabase: ReturnType<typeof createAuthedClient>,
  table: string,
  rows: T[],
  pick: (r: T) => Record<string, unknown>
) {
  for (const r of rows) {
    const patch = pick(r);
    const { error } = await supabase.from(table).update(patch).eq("id", r.id).lte("updated_at", r.updated_at);
    if (error) throw new Error(`${table} update failed: ${error.message}`);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const supabase = createAuthedClient(req);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return json(401, { error: "Unauthorized" });

    const payload = (await req.json()) as SyncPayload;

    // 1) Insert new rows (ignore duplicates)
    await upsertIgnoreDuplicates(supabase, "lists", payload.lists);
    await upsertIgnoreDuplicates(supabase, "list_items", payload.list_items);

    // 2) Update existing rows only if incoming.updated_at is >= current.updated_at
    await conditionalUpdateByUpdatedAt(supabase, "lists", payload.lists, (r) => ({
      title: r.title,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at
    }));

    await conditionalUpdateByUpdatedAt(supabase, "list_items", payload.list_items, (r) => ({
      title: r.title,
      position: r.position,
      completed: r.completed,
      deadline_at: r.deadline_at,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at
    }));

    // 3) Pull changes since last_synced_at
    const nowIso = new Date().toISOString();
    const since = payload.last_synced_at;

    const listsQuery = supabase.from("lists").select("*");
    const itemsQuery = supabase.from("list_items").select("*");
    const sharesQuery = supabase.from("list_shares").select("*");

    if (since) {
      listsQuery.gt("updated_at", since);
      itemsQuery.gt("updated_at", since);
      // Shares don't have updated_at; just return all visible shares for now
    }

    const [{ data: lists, error: listsError }, { data: items, error: itemsError }, { data: shares, error: sharesError }] =
      await Promise.all([listsQuery, itemsQuery, sharesQuery]);

    if (listsError) throw new Error(listsError.message);
    if (itemsError) throw new Error(itemsError.message);
    if (sharesError) throw new Error(sharesError.message);

    const res: SyncResult = {
      last_synced_at: nowIso,
      lists: (lists ?? []) as ListRow[],
      list_items: (items ?? []) as ItemRow[],
      list_shares: (shares ?? []) as ShareRow[]
    };

    return json(200, res);
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});

