-- Supabase PostgreSQL schema
-- Run in Supabase SQL editor

create extension if not exists "uuid-ossp";

-- Components catalog (populated by scraper)
create table if not exists public.components (
  id          text primary key,           -- e.g. "sennheiser-hd-650"
  name        text not null,
  category    text not null,              -- matches ComponentCategory from engine types
  specs       jsonb not null,             -- full Component object from engine schema (minus id/name/category)
  image_url   text,
  manufacturer text,
  notes       text,
  verified    boolean default false,      -- human-reviewed flag
  active      boolean not null default true, -- false = hidden from the public catalog (soft delete)
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Idempotent: add the `active` column for existing databases (the inline column
-- above only applies on a fresh create). Powers admin deactivate/soft-delete.
alter table public.components add column if not exists active boolean not null default true;

-- Free launch (2026-12): the site carries no affiliate links. Drop the old
-- column on existing databases. See db/migrations/2026-12-15-drop-affiliate-url.sql
-- for the guarded one-off version (run after the code that stops selecting it
-- is deployed).
alter table public.components drop column if exists affiliate_url;

-- Chains saved by users
create table if not exists public.chains (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid references auth.users(id) on delete cascade,
  name        text not null default 'My Chain',
  is_public   boolean default false,
  context     jsonb not null,             -- ListeningContext object
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Ordered nodes in a chain
create table if not exists public.chain_nodes (
  id          uuid primary key default uuid_generate_v4(),
  chain_id    uuid references public.chains(id) on delete cascade,
  position    int not null,               -- 0-indexed order in chain
  component_id text references public.components(id),
  cable       jsonb,                      -- Cable object or null (cableToNext)
  unique(chain_id, position)
);

-- Row-level security
alter table public.components  enable row level security;
alter table public.chains      enable row level security;
alter table public.chain_nodes enable row level security;

-- Components are public-read
drop policy if exists "components_public_read" on public.components;
create policy "components_public_read" on public.components
  for select using (true);

-- Chains: owner reads/writes; public chains are readable by all
drop policy if exists "chains_owner_all" on public.chains;
create policy "chains_owner_all" on public.chains
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists "chains_public_read" on public.chains;
create policy "chains_public_read" on public.chains
  for select using (is_public = true);

-- Chain nodes follow chain access
drop policy if exists "chain_nodes_owner_all" on public.chain_nodes;
create policy "chain_nodes_owner_all" on public.chain_nodes
  for all using (
    exists (select 1 from public.chains where id = chain_id and user_id = auth.uid())
  );
drop policy if exists "chain_nodes_public_read" on public.chain_nodes;
create policy "chain_nodes_public_read" on public.chain_nodes
  for select using (
    exists (select 1 from public.chains where id = chain_id and is_public = true)
  );

-- ---------------------------------------------------------------------------
-- Hardening migration (2026-07) — safe to re-run on an existing database.
-- ---------------------------------------------------------------------------

-- category is written by the scraper/LLM: constrain it to the engine's enum.
alter table public.components
  drop constraint if exists components_category_check;
alter table public.components
  add constraint components_category_check check (category in (
    'source', 'turntable', 'dac', 'preamp', 'power_amp',
    'tube_amp_se', 'tube_amp_pp', 'integrated',
    'headphone_amp', 'speaker', 'headphone'
  ));

-- Keep updated_at fresh on every update/upsert (default only covers inserts).
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists components_set_updated_at on public.components;
create trigger components_set_updated_at
  before update on public.components
  for each row execute function public.set_updated_at();

drop trigger if exists chains_set_updated_at on public.chains;
create trigger chains_set_updated_at
  before update on public.chains
  for each row execute function public.set_updated_at();

-- Indexes for the app's query patterns and RLS lookups.
create index if not exists components_category_idx on public.components (category, name);
create index if not exists chains_user_id_idx      on public.chains (user_id);
create index if not exists chain_nodes_chain_id_idx on public.chain_nodes (chain_id);

-- ---------------------------------------------------------------------------
-- Favorites (2026-07) — previously localStorage-only, lost across devices/
-- browsers. Persist per-account instead.
-- ---------------------------------------------------------------------------

create table if not exists public.favorites (
  user_id      uuid references auth.users(id) on delete cascade,
  component_id text references public.components(id) on delete cascade,
  created_at   timestamptz default now(),
  primary key (user_id, component_id)
);

alter table public.favorites enable row level security;

drop policy if exists "favorites_owner_all" on public.favorites;
create policy "favorites_owner_all" on public.favorites
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists favorites_user_id_idx on public.favorites (user_id);

-- ---------------------------------------------------------------------------
-- Catalog governance (2026-07) — user submissions are quarantined until an
-- admin reviews them, and submitting requires a paid entitlement.
-- Safe to re-run on an existing database.
-- ---------------------------------------------------------------------------

-- Who submitted a component. NULL = curated (admin-seeded or admin-added);
-- these are the rows that were already public before this migration, so the
-- existing catalog stays visible untouched.
alter table public.components
  add column if not exists created_by uuid references auth.users(id) on delete set null;

create index if not exists components_created_by_idx on public.components (created_by);

-- Per-user entitlement. `tier` drives whether a user may submit components at
-- all; a billing webhook writes this column once payments are wired up.
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  tier       text not null default 'free',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles
  drop constraint if exists profiles_tier_check;
alter table public.profiles
  add constraint profiles_tier_check check (tier in ('free', 'paid'));

alter table public.profiles enable row level security;

-- A user may read their own profile; only the service key may write it, so a
-- user cannot promote themselves to 'paid'.
drop policy if exists "profiles_owner_read" on public.profiles;
create policy "profiles_owner_read" on public.profiles
  for select using (auth.uid() = id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Give every existing and future auth user a free-tier profile row.
insert into public.profiles (id)
  select id from auth.users
  on conflict (id) do nothing;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Pro waitlist (2026-12) — also in db/migrations/2026-12-15-pro-waitlist.sql
-- ---------------------------------------------------------------------------
create table if not exists public.pro_waitlist (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (char_length(email) between 3 and 320),
  price_answer text not null check (price_answer in ('3', '5', '8', 'nothing')),
  source       text not null default 'direct'
               check (source in ('verdict', 'saved-limit-prompt', 'nav', 'direct')),
  user_id      uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

-- One entry per address, case-insensitive. A repeat insert fails with 23505,
-- which the app treats as "already on the list" and thanks the visitor anyway.
create unique index if not exists pro_waitlist_email_key
  on public.pro_waitlist (lower(email));

alter table public.pro_waitlist enable row level security;

-- Insert only. A signed-in user may attach only their own id; anonymous
-- entries carry no user id. No select/update/delete policies, so those are
-- denied to anon and authenticated roles.
drop policy if exists "pro_waitlist_insert" on public.pro_waitlist;
create policy "pro_waitlist_insert" on public.pro_waitlist
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

grant insert on public.pro_waitlist to anon, authenticated;
