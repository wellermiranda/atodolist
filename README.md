# A Todo List (PWA-first, Supabase)

Offline-first, shareable todo lists with ULID IDs, optional deadlines, and an Expiring view.

## Local dev (PWA)

1. Create `packages/web/.env.local` from `packages/web/.env.example`
2. Install deps:

```bash
npm install
```

3. Run:

```bash
npm run dev
```

## Supabase deployment (schema + Edge Functions)

This repo is prepared for Supabase CLI-based deployments from `./supabase`.

Files of interest:
- `supabase/migrations/20260317140100_init.sql`
- `supabase/functions/sync`
- `supabase/functions/share_list`
- `supabase/functions/revoke_share`

