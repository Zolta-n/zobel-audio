import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { fullComponentName } from "@/lib/componentTitle";
import { brandSlug } from "@/lib/brands";
import {
  evaluatePair,
  passingAlternatives,
  type PairComponent,
  type PairEvaluation,
  type PairingEntry,
  type PairingsFile,
} from "@/lib/pairings";
import pairingsJson from "@/data/pairings.json";

/**
 * Server-side access to the committed pairing list (web/data/pairings.json)
 * and live component data.
 *
 * Reads are cookie-free (plain anon client), like lib/publicCatalog.ts, so
 * pairing pages and the sitemap stay statically generated and revalidate on
 * a timer. The visibility filter matches the public catalogue rule.
 */

export const PAIRINGS = pairingsJson as unknown as PairingsFile;

const BY_SLUG = new Map(PAIRINGS.pairs.map((p) => [p.slug, p]));

export function getPairingEntry(slug: string): PairingEntry | undefined {
  return BY_SLUG.get(slug);
}

/** Display name from the reviewed snapshot (index pages, link lists). */
export function snapshotName(id: string): string {
  const c = PAIRINGS.components[id];
  return c ? fullComponentName(c.manufacturer, c.name) : id;
}

export function snapshotBrand(id: string): string | null {
  return PAIRINGS.components[id]?.manufacturer ?? null;
}

/** Pairing pages a component appears in, either side. */
export function pairingsForComponent(id: string): PairingEntry[] {
  return PAIRINGS.pairs.filter((p) => p.sourceId === id || p.loadId === id);
}

/** Pairing pages where either component belongs to the brand. */
export function pairingsForBrand(slug: string): PairingEntry[] {
  return PAIRINGS.pairs.filter((p) =>
    [p.sourceId, p.loadId].some((id) => {
      const b = snapshotBrand(id);
      return b != null && brandSlug(b) === slug;
    }),
  );
}

function fromSnapshot(ids: string[]): Map<string, PairComponent> {
  return new Map(ids.flatMap((id) => (PAIRINGS.components[id] ? [[id, PAIRINGS.components[id]!]] : [])));
}

/**
 * Live public components by id. Without Supabase (local dev, tests) the
 * reviewed snapshot stands in. A component missing from the result was
 * deleted, deactivated or is not public.
 *
 * If the lookup itself fails (network error, database hiccup during a
 * build), the reviewed snapshot stands in too, loudly logged: one failed
 * query must not fail the whole deploy or 404 a page. The page revalidates
 * daily, so live data replaces the snapshot on the next successful run.
 */
export async function loadPublicComponents(ids: string[]): Promise<Map<string, PairComponent>> {
  const unique = [...new Set(ids)];
  if (!isSupabaseConfigured()) return fromSnapshot(unique);
  try {
    return await queryPublicComponents(unique);
  } catch (err) {
    console.error("[pairings] live component lookup failed, using the reviewed snapshot:", err);
    return fromSnapshot(unique);
  }
}

async function queryPublicComponents(unique: string[]): Promise<Map<string, PairComponent>> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const out = new Map<string, PairComponent>();
  // Chunked: keeps the `in (...)` filter well inside URL length limits.
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await supabase
      .from("components")
      .select("id, name, category, manufacturer, specs")
      .in("id", unique.slice(i, i + 100))
      .neq("active", false)
      .or("created_by.is.null,verified.is.true");
    if (error) throw new Error(`[pairings] component lookup failed: ${error.message}`);
    for (const row of data ?? []) {
      const specs = (row.specs ?? {}) as { inputs?: PairComponent["inputs"]; outputs?: PairComponent["outputs"] };
      out.set(row.id as string, {
        id: row.id as string,
        name: row.name as string,
        category: row.category as PairComponent["category"],
        manufacturer: (row.manufacturer as string | null) ?? null,
        inputs: specs.inputs ?? [],
        outputs: specs.outputs ?? [],
      });
    }
  }
  return out;
}

export interface LivePairing {
  entry: PairingEntry;
  source: PairComponent;
  load: PairComponent;
  ev: PairEvaluation;
  alternatives: PairComponent[];
}

/**
 * Evaluate a pairing on live data. null when either component is no longer
 * public (the page 404s). An evaluation that is no longer complete is still
 * returned; the page then renders with noindex and the sitemap drops it.
 */
export async function loadLivePairing(entry: PairingEntry): Promise<LivePairing | null> {
  const comps = await loadPublicComponents([entry.sourceId, entry.loadId, ...entry.alternatives]);
  const source = comps.get(entry.sourceId);
  const load = comps.get(entry.loadId);
  if (!source || !load) return null;
  const ev = evaluatePair(source, load);
  if (!ev) return null;
  const alternatives = passingAlternatives(
    { verdict: ev.verdict, alternatives: entry.alternatives },
    source,
    load,
    (id) => comps.get(id),
  );
  return { entry, source, load, ev, alternatives };
}

/** Slugs of pairings that still evaluate as complete on live data (sitemap). */
export async function indexablePairingSlugs(): Promise<string[]> {
  const ids = PAIRINGS.pairs.flatMap((p) => [p.sourceId, p.loadId]);
  const comps = await loadPublicComponents(ids);
  return PAIRINGS.pairs
    .filter((p) => {
      const s = comps.get(p.sourceId);
      const l = comps.get(p.loadId);
      return s && l && evaluatePair(s, l)?.complete;
    })
    .map((p) => p.slug);
}
