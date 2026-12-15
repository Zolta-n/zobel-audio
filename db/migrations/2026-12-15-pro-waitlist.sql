-- Pro waitlist (/pro). Safe to re-run. Run in the Supabase SQL editor BEFORE
-- (or right after) deploying feat/tracking-seo; until it exists, /pro shows
-- an error on submit.
--
-- Access: anyone may insert (anon or signed in); nobody but the service role
-- may read, update or delete. The admin app reads with the service key.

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
