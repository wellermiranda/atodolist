---
name: Todo app with service abstractions
overview: Revised architecture plan for an offline-first, shareable todo app on Supabase, enforcing a strict abstraction layer (ports/adapters) around auth, remote API, and local storage.
---

# Todo List App – Offline-first, shareable (PWA first) on Supabase with strict service abstractions

## Goals

- **Multiple lists** per user; **shareable** with others; **offline-first** create and use; **sync** when online to Supabase Postgres.
- **Initial scope:** Progressive Web App (PWA). **Mobile is a follow-up** that should reuse `packages/core` and implement the same ports with a SQLite adapter.
- **Use case 1:** Create list + items offline; share only when online.
- **Use case 2:** Shared list; work offline (toggle/sort/add); sync when online; **last-write-wins per entity** when multiple users were offline.
- **Use case 3:** Anyone who has access can add and sort items.
- **Constraint:** Must have an **abstraction layer for any external service**: remote database/API, authentication, and local database.

---

## Key architectural decision: Ports & Adapters (Hexagonal)

All integration points are behind interfaces (“ports”) defined in `packages/core`. Platform-specific code provides implementations (“adapters”).

```mermaid
flowchart TB
  subgraph core [packages/core]
    Domain[Domain types + LWW merge]
    SyncEngine[Sync engine]
    Ports[Ports: AuthPort, RemoteSyncPort, LocalStorePort, NetworkPort, ClockPort]
  end

  subgraph web [packages/web]
    WebUI[React PWA]
    WebAdapters[Adapters: SupabaseAuth, SupabaseEdgeSync, IndexedDbStore]
  end

  subgraph supabase [Supabase]
    Auth[Supabase Auth]
    Edge[Edge Function: sync + share]
    DB[(Supabase Postgres + RLS)]
  end

  WebUI --> core
  core --> WebAdapters
  WebAdapters --> Auth
  WebAdapters --> Edge
  Edge --> DB
```



**Rule:** UI code must not call Supabase SDK or IndexedDB/SQLite directly; it calls **core use-cases**, which call **ports**.

---

## Monorepo layout

- `packages/core`
  - Domain types (`List`, `ListItem`, `ListShare`, `SyncPayload`, `SyncResult`)
  - Pure merge logic (LWW)
  - Sync engine orchestration (depends only on ports)
  - Port interfaces (below)
- `packages/web`
  - React UI
  - Web adapters: IndexedDB + Supabase
- `supabase/`
  - Migrations (tables, indexes)
  - RLS policies
  - Edge Functions: `sync`, `share_list`, `revoke_share`

**Follow-up (mobile):** add `packages/mobile` (Expo) later with adapters `SqliteStore` + the same Supabase adapters, without changing core.

---

## IDs: ULID

- `lists.id` and `list_items.id` are **ULIDs**.
- Clients generate ULIDs offline (single implementation in `packages/core`).
- Store ULIDs in Postgres as `text` (or `char(26)`) and index.

---

## Data model (Supabase Postgres)

- **auth.users** (Supabase managed) – identity source of truth; app tables reference `auth.users.id`.
- **lists** – `id` (ulid text), `owner_id` (uuid -> auth.users.id), `title`, `updated_at`, `created_at`, optional `deleted_at`.
- **list_items** – `id` (ulid text), `list_id` (ulid text FK), `title`, `position`, `completed`, **optional `deadline_at` (timestamptz)**, `updated_at`, `created_at`, optional `deleted_at`.
- **list_shares** – `list_id`, `user_id`, `role` (`editor`), `created_at`; unique `(list_id, user_id)`.

## **Indexes to add (for expiring queries):**\n+- `list_items(list_id, deadline_at)`\n+- Optional: `list_items(deadline_at)` (only if you plan server-side “expiring” endpoints; otherwise local queries are enough)\n+\n ---

## Ports (interfaces) required by `packages/core`

- `**AuthPort`**
  - `getUserId(): Promise<string | null>` (auth.uid)
  - `getAccessToken(): Promise<string | null>`
  - `onAuthStateChanged(cb): Unsubscribe` (optional)
- `**RemoteSyncPort`** (Supabase Edge Functions behind it)
  - `sync(payload: SyncPayload, accessToken: string): Promise<SyncResult>`
  - `shareList(listId, email, role, accessToken): Promise<void>`
  - `revokeShare(listId, userId, accessToken): Promise<void>`
- `**LocalStorePort`** (IndexedDB/SQLite behind it)
  - CRUD for lists/items/shares
  - queries for “outbound changes since `last_synced_at`”
  - atomic apply of inbound changes + metadata update
- `**NetworkPort**`
  - `isOnline(): boolean`
  - `onOnline(cb): Unsubscribe`
- `**ClockPort**`
  - `nowMs(): number` (used for local timestamps and deterministic tests)

This keeps the domain/sync engine completely decoupled from Supabase, SQLite, IndexedDB, and platform APIs.

---

## Sync design (LWW per entity)

- Apply LWW **per list row** and **per list_item row** based on `updated_at`.
- Clients compute outbound changes by querying local rows where `updated_at > last_synced_at` plus tombstones.
- Edge Function `sync` merges inbound rows into Postgres, constrained by RLS and membership.
- Server returns all changes after `last_synced_at` for lists user can access.
- Client merges inbound using core LWW functions, then updates `last_synced_at`.

**Important:** With LWW, concurrent edits to the same item may overwrite; different items merge cleanly.

---

## Supabase implementation details

### Edge Functions

- `POST /functions/v1/sync` – accepts `SyncPayload`, returns `SyncResult`.
- `POST /functions/v1/share_list` – looks up user by email (or triggers invite), inserts `list_shares`.
- `POST /functions/v1/revoke_share` – removes share.

### RLS policies (high level)

- `lists`: read/write if `owner_id = auth.uid()` OR user is in `list_shares`.
- `list_items`: read/write if user can access parent list.
- `list_shares`: readable by list members; writable via Edge Functions (recommended) to centralize rules and email lookup.

---

## Offline behavior

- All user actions write to local store through `LocalStorePort`.
- “Share” is disabled or queued while offline; executed when `NetworkPort` reports online.
- When online, `SyncEngine` obtains token via `AuthPort`, pushes via `RemoteSyncPort`, then applies inbound results.

## Deadlines

Editing an item’s `deadline_at` is just another item update; it’s stored locally, works offline, and is synced via the same LWW per-item rule.

---

## UI layout inspiration (from provided mock)

Use this screen pattern as the baseline for the PWA (mobile-first responsive design):

- **Color palette (design tokens)**:
  - **Primary (Blue_Surf)**: `#3B5B8A` (use for primary actions like Add, key highlights, and active states)
  - **Secondary (Saltwater_Sky)**: `#D0E2F2` (use for soft backgrounds, selected tab fill, and subtle surfaces)
- **Top bar**: list title on the left; actions on the right:
  - **Edit** (secondary button)
  - **Add** (primary/highlighted button)
- **Content**: items displayed as **rounded cards** with:
  - leading **icon/avatar** (optional)
  - **title**
  - **time/deadline** (secondary text; derived from `deadline_at` when present)
  - trailing **chevron** to open item details
- **Grouping**: show items **grouped by date** (e.g. “13 Feb, Mon”, “14 Feb, Tue”). Items without `deadline_at` group under **No_deadline** (or appear at the end).
- **Bottom navigation**: pill-style **list tabs** (e.g. Important / General / Daily_Task) to switch lists quickly.
- **Expiring page/screen**: same card style + date grouping, but with a segmented switch:
  - **Today** / **Week** / **Month**
  - “Week” = next 7 days; “Month” = next 30 days; powered by a **local query** so it works offline.

This is purely UI/UX; all reads/writes still go through core use-cases and ports (no direct Supabase/DB calls from UI).

---

## Tech stack (aligned to the abstraction requirement)

- **Core:** TypeScript + ULID generator.
- **Web adapter layer:** IndexedDB (Dexie or idb) + Supabase JS client (wrapped behind ports).
- **Backend:** Supabase migrations + RLS + Edge Functions.

---

## Implementation order

1. `packages/core`: domain types, ULID, LWW merge, define ports, implement `SyncEngine` against ports.
2. `supabase/`: migrations (tables + indexes, including `deadline_at`), RLS policies, Edge Functions (`sync`, `share_list`, `revoke_share`).
3. `packages/web`: adapters implementing ports (SupabaseAuth, SupabaseEdgeSync, IndexedDbStore, Network), minimal PWA UI.\n+   - Add an **Expiring** page: items due **today**, **next 7 days**, **next 30 days** (works offline via local queries).\n+4. Polish: background sync, better conflict UX, soft-deletes/tombstones.\n+5. Follow-up: `packages/mobile` (Expo) with `SqliteStore` + the same ports and UX patterns.

