-- Supabase PostgreSQL schema
-- Run in Supabase SQL editor

create extension if not exists "uuid-ossp";

-- Components catalog (populated by scraper)
create table if not exists public.components (
  id          text primary key,           -- e.g. "sennheiser-hd-650"
  name        text not null,
  category    text not null,              -- matches ComponentCategory from engine types
  specs       jsonb not null,             -- full Component object from engine schema (minus id/name/category)
  affiliate_url text,                     -- Amazon/Crutchfield affiliate link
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

-- Stripe customer id, written by the billing webhook. Needed because a
-- `customer.subscription.deleted` event identifies a Stripe *customer*, not a
-- Supabase user — without this mapping there is no way to know whose tier to
-- revoke on cancellation. Unique so one Stripe customer cannot be attached to
-- two accounts.
alter table public.profiles
  add column if not exists stripe_customer_id text;
create unique index if not exists profiles_stripe_customer_id_key
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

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
