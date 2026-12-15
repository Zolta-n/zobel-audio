import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { SEED_CATALOG } from "@/lib/seedCatalog";

/**
 * Cookie-free read of the publicly visible catalogue.
 *
 * Deliberately does NOT go through getComponents(): that resolves the current
 * viewer via cookies(), which is a request-time API and would make
 * sitemap.ts/robots.ts dynamic instead of cached. Nothing here is
 * user-specific, so a plain anon client is both correct and cacheable.
 *
 * The filter mirrors the anonymous branch of the catalogue visibility rule in
 * lib/getComponents.ts — curated rows plus admin-approved submissions. Keep the
 * two in sync.
 */
export interface PublicCatalogEntry {
  id: string;
  name: string;
  category: string;
  manufacturer: string | null;
  updatedAt: Date | null;
}

export async function getPublicCatalogEntries(): Promise<PublicCatalogEntry[]> {
  // Local development without Supabase: the seed catalog, same as getComponents().
  if (!isSupabaseConfigured()) {
    return SEED_CATALOG.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      manufacturer: c.manufacturer ?? null,
      updatedAt: null,
    }));
  }

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    // Paged: the catalogue is past PostgREST's 1000-row response cap.
    const data = await fetchAllRows<{
      id: string;
      name: string;
      category: string;
      manufacturer: string | null;
      updated_at: string | null;
    }>((from, to) =>
      supabase
        .from("components")
        .select("id, name, category, manufacturer, updated_at")
        .neq("active", false)
        .or("created_by.is.null,verified.is.true")
        .order("id")
        .range(from, to),
    );

    return data.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      manufacturer: row.manufacturer,
      updatedAt: row.updated_at ? new Date(row.updated_at as string) : null,
    }));
  } catch (err) {
    // A sitemap missing its component URLs is far better than a build failure
    // or a 500 — but it must be visible, not silent.
    console.error("[getPublicCatalogEntries] failed, sitemap and brand pages will omit components:", err);
    return [];
  }
}
