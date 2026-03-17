import { createAuthedClient, createAdminClient } from "../_shared/supabaseClient.ts";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

type Body = {
  list_id: string;
  user_id: string;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const authed = createAuthedClient(req);
    const { data: auth } = await authed.auth.getUser();
    if (!auth?.user) return json(401, { error: "Unauthorized" });

    const body = (await req.json()) as Body;
    if (!body.list_id || !body.user_id) return json(400, { error: "Missing list_id or user_id" });

    // Ensure caller owns the list
    const { data: list, error: listErr } = await authed.from("lists").select("id, owner_id").eq("id", body.list_id).single();
    if (listErr) return json(404, { error: "List not found" });
    if (list.owner_id !== auth.user.id) return json(403, { error: "Only list owner can revoke" });

    const admin = createAdminClient();
    const { error } = await admin.from("list_shares").delete().eq("list_id", body.list_id).eq("user_id", body.user_id);
    if (error) throw new Error(error.message);

    return json(200, { ok: true });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});

