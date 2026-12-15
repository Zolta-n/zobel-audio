-- Drop components.affiliate_url (free launch: no affiliate links).
--
-- Run ONLY AFTER the feat/free-launch code is deployed to production: the
-- previous code selects affiliate_url explicitly and would fail without it.
-- Run in the Supabase SQL editor (or psql). Safe to re-run.
--
-- Guards:
--   - aborts if any row still holds a link, so no data is lost silently;
--   - plain DROP (no CASCADE): if a view, function or policy still depended on
--     the column, Postgres refuses and nothing changes.
-- The nightly catalog sync (scripts/catalog-to-sql.mjs) never touches this column.

begin;

do $$
declare
  n int;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'components'
               and column_name = 'affiliate_url') then
    execute 'select count(*) from public.components where affiliate_url is not null' into n;
    if n > 0 then
      raise exception 'components.affiliate_url still has % non-null value(s); not dropping', n;
    end if;
  end if;
end $$;

alter table public.components drop column if exists affiliate_url;

commit;
