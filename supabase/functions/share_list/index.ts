import { createAdminClient, createAuthedClient } from "../_shared/supabaseClient.ts";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

type Body = {
  list_id: string;
  email: string;
  role: "editor";
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const authed = createAuthedClient(req);
    const { data: auth } = await authed.auth.getUser();
    if (!auth?.user) return json(401, { error: "Unauthorized" });

    const body = (await req.json()) as Body;
    if (!body.list_id || !body.email) return json(400, { error: "Missing list_id or email" });

    // Ensure caller owns the list
    const { data: list, error: listErr } = await authed.from("lists").select("id, owner_id").eq("id", body.list_id).single();
    if (listErr) return json(404, { error: "List not found" });
    if (list.owner_id !== auth.user.id) return json(403, { error: "Only list owner can share" });

    const admin = createAdminClient();

    // Lookup user by email (must exist)
    const { data: users, error: usersErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (usersErr) throw new Error(usersErr.message);
    const target = users.users.find((u) => (u.email ?? "").toLowerCase() === body.email.toLowerCase());
    if (!target) return json(404, { error: "User not found for email" });

    if (target.id === auth.user.id) return json(400, { error: "Cannot share with yourself" });

    const { error: upsertErr } = await admin
      .from("list_shares")
      .upsert(
        {
          list_id: body.list_id,
          user_id: target.id,
          role: body.role ?? "editor"
        },
        { onConflict: "list_id,user_id" }
      );
    if (upsertErr) throw new Error(upsertErr.message);

    return json(200, { ok: true });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
});

