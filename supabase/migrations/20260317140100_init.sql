-- Core schema for offline-first shareable todo lists (ULID ids)

create table if not exists public.lists (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create table if not exists public.list_items (
  id text primary key,
  list_id text not null references public.lists(id) on delete cascade,
  title text not null,
  position integer not null default 0,
  completed boolean not null default false,
  deadline_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null
);

create table if not exists public.list_shares (
  list_id text not null references public.lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('editor')),
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create index if not exists list_items_list_id_deadline_at_idx on public.list_items (list_id, deadline_at);

-- Optional: keep updated_at fresh for server-side edits
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at_lists on public.lists;
create trigger set_updated_at_lists
before update on public.lists
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_list_items on public.list_items;
create trigger set_updated_at_list_items
before update on public.list_items
for each row execute function public.set_updated_at();

-- RLS
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.list_shares enable row level security;

-- Helper: list access check
create or replace function public.can_access_list(p_list_id text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.lists l
    where l.id = p_list_id
      and (
        l.owner_id = auth.uid()
        or exists (
          select 1 from public.list_shares s
          where s.list_id = l.id and s.user_id = auth.uid()
        )
      )
  );
$$;

-- lists policies
drop policy if exists lists_select on public.lists;
create policy lists_select
on public.lists
for select
using (
  owner_id = auth.uid()
  or exists (select 1 from public.list_shares s where s.list_id = lists.id and s.user_id = auth.uid())
);

drop policy if exists lists_insert on public.lists;
create policy lists_insert
on public.lists
for insert
with check (owner_id = auth.uid());

drop policy if exists lists_update on public.lists;
create policy lists_update
on public.lists
for update
using (
  owner_id = auth.uid()
  or exists (select 1 from public.list_shares s where s.list_id = lists.id and s.user_id = auth.uid())
)
with check (
  owner_id = auth.uid()
  or exists (select 1 from public.list_shares s where s.list_id = lists.id and s.user_id = auth.uid())
);

drop policy if exists lists_delete on public.lists;
create policy lists_delete
on public.lists
for delete
using (owner_id = auth.uid());

-- list_items policies
drop policy if exists list_items_select on public.list_items;
create policy list_items_select
on public.list_items
for select
using (public.can_access_list(list_id));

drop policy if exists list_items_insert on public.list_items;
create policy list_items_insert
on public.list_items
for insert
with check (public.can_access_list(list_id));

drop policy if exists list_items_update on public.list_items;
create policy list_items_update
on public.list_items
for update
using (public.can_access_list(list_id))
with check (public.can_access_list(list_id));

drop policy if exists list_items_delete on public.list_items;
create policy list_items_delete
on public.list_items
for delete
using (public.can_access_list(list_id));

-- list_shares policies (prefer mutations via Edge Functions, but allow read to members)
drop policy if exists list_shares_select on public.list_shares;
create policy list_shares_select
on public.list_shares
for select
using (public.can_access_list(list_id));

-- Restrict direct writes: only list owners can manage shares from SQL/PostgREST (Edge Function still recommended)
drop policy if exists list_shares_insert on public.list_shares;
create policy list_shares_insert
on public.list_shares
for insert
with check (
  exists (select 1 from public.lists l where l.id = list_shares.list_id and l.owner_id = auth.uid())
);

drop policy if exists list_shares_delete on public.list_shares;
create policy list_shares_delete
on public.list_shares
for delete
using (
  exists (select 1 from public.lists l where l.id = list_shares.list_id and l.owner_id = auth.uid())
);

