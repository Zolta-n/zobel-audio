#!/usr/bin/env node
/**
 * Build a SQL migration that replaces the curated part of public.components
 * with the verified catalog from the `catalog/spec-collection` branch.
 *
 * Usage:
 *   git worktree add ../zobel-catalog origin/catalog/spec-collection --detach
 *   node scripts/catalog-to-sql.mjs [--only-checked] [--keep-used] \
 *     ../zobel-catalog/catalog db/generated/catalog-import.sql
 *
 *   --only-checked  import only `checked` rows (skip `collected`)
 *   --keep-used     curated rows not in the catalog that saved chains or
 *                   favorites still use are left as they are, not deleted.
 *                   The 2026-12-14 production import used both flags.
 *
 * Then review the file and run it in the Supabase SQL editor (or with psql).
 *
 * What the SQL does, in one transaction:
 *   - imports every devices.csv row with spec_status `checked` (verified=true)
 *     or `collected` (verified=false, not yet second-checked);
 *   - deletes curated rows (created_by IS NULL) that are not in the catalog,
 *     together with chain_nodes that point at them (favorites cascade);
 *   - keeps user submissions (created_by IS NOT NULL) untouched, and aborts if
 *     one of them shares an id with a catalog record;
 *   - upserts the catalog rows. Rows whose id already existed keep their
 *     affiliate_url and image_url.
 *
 * Specs are copied unchanged: `null` means "not published", which is what the
 * engine and findMissingSpecs already expect. Provenance (field_meta, sources,
 * missing_fields) stays in the catalog files; components has no columns for it.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const CATEGORIES = new Set([
  "source", "turntable", "dac", "preamp", "power_amp", "tube_amp_se",
  "tube_amp_pp", "integrated", "headphone_amp", "speaker", "headphone",
]);

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [catalogArg, outArg] = args.filter((a) => !a.startsWith("--"));
const maxDeleteArg = [...flags].find((f) => f.startsWith("--max-delete="));
const MAX_DELETE = maxDeleteArg ? Number(maxDeleteArg.split("=")[1]) : null;
const unknown = [...flags].filter((f) => !["--only-checked", "--keep-used"].includes(f) && f !== maxDeleteArg);
if (MAX_DELETE !== null && !(Number.isInteger(MAX_DELETE) && MAX_DELETE >= 0)) unknown.push(maxDeleteArg);
if (!catalogArg || !outArg || unknown.length) {
  console.error(
    "usage: node scripts/catalog-to-sql.mjs [--only-checked] [--keep-used] [--max-delete=N] <catalog-dir> <out.sql>\n" +
    "  --only-checked  import only spec_status=checked (skip collected)\n" +
    "  --keep-used     old curated rows still used by chains/favorites are kept\n" +
    "                  as they are; only unused ones are deleted\n" +
    "  --max-delete=N  abort (change nothing) if more than N components would be deleted",
  );
  process.exit(2);
}
const IMPORT_STATUSES = new Set(flags.has("--only-checked") ? ["checked"] : ["checked", "collected"]);
const KEEP_USED = flags.has("--keep-used");
const catalogDir = resolve(catalogArg);
const repoRoot = dirname(catalogDir); // spec_file paths in devices.csv start with "catalog/"

/** Minimal RFC 4180 CSV parser (quoted fields, embedded commas/quotes/newlines). */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

const q = (s) => (s == null || s === "" ? "null" : `'${String(s).replaceAll("'", "''")}'`);

const devices = parseCsv(readFileSync(join(catalogDir, "devices.csv"), "utf8"));
const picked = devices.filter((d) => IMPORT_STATUSES.has(d.spec_status));
const errors = [];
const records = [];

for (const d of picked) {
  if (!d.spec_file) { errors.push(`${d.id}: no spec_file`); continue; }
  let rec;
  try {
    rec = JSON.parse(readFileSync(join(repoRoot, d.spec_file), "utf8"));
  } catch (e) {
    errors.push(`${d.id}: cannot read ${d.spec_file} (${e.message})`); continue;
  }
  if (rec.id !== d.id) errors.push(`${d.id}: record id is ${rec.id}`);
  if (!rec.name) errors.push(`${d.id}: no name`);
  if (!CATEGORIES.has(rec.category)) errors.push(`${d.id}: bad category ${rec.category}`);
  if (!Array.isArray(rec.specs?.inputs) || !Array.isArray(rec.specs?.outputs)) {
    errors.push(`${d.id}: specs.inputs/outputs must be arrays`);
  }
  const specs = { inputs: rec.specs.inputs, outputs: rec.specs.outputs };
  if (rec.specs.dac != null) specs.dac = rec.specs.dac;
  records.push({
    id: rec.id,
    name: rec.name,
    category: rec.category,
    manufacturer: rec.manufacturer || d.brand,
    specs,
    notes: rec.notes,
    verified: d.spec_status === "checked",
  });
}

const dupes = records.map((r) => r.id).filter((id, i, a) => a.indexOf(id) !== i);
if (dupes.length) errors.push(`duplicate ids: ${[...new Set(dupes)].join(", ")}`);
if (errors.length) {
  console.error(`Refusing to write SQL, ${errors.length} problem(s):\n  ${errors.join("\n  ")}`);
  process.exit(1);
}

const values = records
  .map((r) =>
    `  (${q(r.id)}, ${q(r.name)}, ${q(r.category)}, ${q(r.manufacturer)}, ` +
    `${q(JSON.stringify(r.specs))}::jsonb, ${q(r.notes)}, ${r.verified})`)
  .join(",\n");

const verifiedCount = records.filter((r) => r.verified).length;
const sql = `-- Generated by scripts/catalog-to-sql.mjs on ${new Date().toISOString()}
-- Source: catalog/devices.csv, spec_status checked (${verifiedCount}) + collected (${records.length - verifiedCount})
-- Replaces curated components (created_by IS NULL); user submissions are kept.
-- Runs as one transaction: any error leaves the database unchanged.

begin;

create temp table _catalog (
  id text primary key, name text not null, category text not null,
  manufacturer text, specs jsonb not null, notes text, verified boolean not null
) on commit drop;

insert into _catalog (id, name, category, manufacturer, specs, notes, verified) values
${values};

do $$
declare
  clash   text;
  n_del   int;
  n_nodes int;
  n_favs  int;
  n_gone  int;
begin
  select string_agg(c.id, ', ') into clash
    from public.components c join _catalog n using (id)
   where c.created_by is not null;
  if clash is not null then
    raise exception 'User-submitted components share ids with the catalog: %', clash;
  end if;

  select count(*) into n_del from public.components c
   where c.created_by is null and not exists (select 1 from _catalog n where n.id = c.id);
  select count(*) into n_nodes from public.chain_nodes cn
    join public.components c on c.id = cn.component_id
   where c.created_by is null and not exists (select 1 from _catalog n where n.id = c.id);
  select count(*) into n_favs from public.favorites f
    join public.components c on c.id = f.component_id
   where c.created_by is null and not exists (select 1 from _catalog n where n.id = c.id);
  raise notice '% old curated components not in catalog; % chain nodes and % favorites use them (${KEEP_USED ? "used ones kept, rest deleted" : "all deleted"})',
    n_del, n_nodes, n_favs;
${MAX_DELETE === null ? "" : `
  select count(*) into n_gone from public.components c
   where c.created_by is null and not exists (select 1 from _catalog n where n.id = c.id)${KEEP_USED ? `
     and not exists (select 1 from public.chain_nodes cn where cn.component_id = c.id)
     and not exists (select 1 from public.favorites f where f.component_id = c.id)` : ""};
  if n_gone > ${MAX_DELETE} then
    raise exception 'Would delete % components, more than --max-delete=${MAX_DELETE}; nothing changed', n_gone;
  end if;
`}
end $$;

${KEEP_USED ? `-- --keep-used: old curated rows that saved chains or favorites still use are
-- left untouched (still visible), so those chains and favorites keep working.
delete from public.components c
 where c.created_by is null
   and not exists (select 1 from _catalog n where n.id = c.id)
   and not exists (select 1 from public.chain_nodes cn where cn.component_id = c.id)
   and not exists (select 1 from public.favorites f where f.component_id = c.id);
` : `delete from public.chain_nodes cn
 using public.components c
 where c.id = cn.component_id
   and c.created_by is null
   and not exists (select 1 from _catalog n where n.id = c.id);

delete from public.components c
 where c.created_by is null
   and not exists (select 1 from _catalog n where n.id = c.id);
`}
insert into public.components
  (id, name, category, manufacturer, specs, notes, verified, active, created_by)
select id, name, category, manufacturer, specs, notes, verified, true, null
  from _catalog
on conflict (id) do update set
  name         = excluded.name,
  category     = excluded.category,
  manufacturer = excluded.manufacturer,
  specs        = excluded.specs,
  notes        = excluded.notes,
  verified     = excluded.verified
-- Rewrite only rows whose catalog data changed (keeps updated_at meaningful).
-- \`active\` is left alone so an admin's hide/soft-delete survives re-imports.
where (components.name, components.category, components.manufacturer,
       components.specs, components.notes, components.verified)
  is distinct from
      (excluded.name, excluded.category, excluded.manufacturer,
       excluded.specs, excluded.notes, excluded.verified);

commit;
`;

mkdirSync(dirname(resolve(outArg)), { recursive: true });
writeFileSync(outArg, sql);
console.log(
  `Wrote ${outArg}: ${records.length} components ` +
  `(${verifiedCount} checked → verified, ${records.length - verifiedCount} collected → unverified).`,
);
