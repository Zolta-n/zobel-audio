import { unstable_rethrow } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { isSupabaseConfigured } from "@/lib/env";
import { SEED_CATALOG } from "@/lib/seedCatalog";
import type { UIComponent } from "@/types";

export interface RelatedComponent {
  id: string;
  name: string;
  manufacturer: string | null;
}

const MAX = 6;

/**
 * Up to six public components related to `c`: same brand and category first,
 * then the same category from other brands (the catalogue has no price data,
 * so there is no price tier to match on). Deterministic: other-brand picks are
 * the ids that follow this one alphabetically, wrapping around, so each page
 * links onward through the category.
 */
export async function getRelatedComponents(c: UIComponent): Promise<RelatedComponent[]> {
  if (!isSupabaseConfigured()) {
    const pick = (x: UIComponent) => ({ id: x.id, name: x.name, manufacturer: x.manufacturer ?? null });
    const same = SEED_CATALOG.filter((x) => x.id !== c.id && x.category === c.category);
    return same.slice(0, MAX).map(pick);
  }

  try {
    const supabase = await createServerSupabaseClient();
    const base = () =>
      supabase
        .from("components")
        .select("id, name, manufacturer")
        .eq("category", c.category)
        .neq("id", c.id)
        .neq("active", false)
        .or("created_by.is.null,verified.is.true");

    const out: RelatedComponent[] = [];
    if (c.manufacturer) {
      const { data } = await base().eq("manufacturer", c.manufacturer).order("name").limit(MAX);
      out.push(...((data ?? []) as RelatedComponent[]));
    }

    const need = () => MAX - out.length;
    const notBrand = <T extends { neq: (col: string, v: string) => T }>(q: T) =>
      c.manufacturer ? q.neq("manufacturer", c.manufacturer) : q;
    if (need() > 0) {
      const { data } = await notBrand(base()).gt("id", c.id).order("id").limit(need());
      out.push(...((data ?? []) as RelatedComponent[]));
    }
    if (need() > 0) {
      const { data } = await notBrand(base()).lt("id", c.id).order("id").limit(need());
      out.push(...((data ?? []) as RelatedComponent[]));
    }
    return out;
  } catch (err) {
    unstable_rethrow(err);
    console.error(`[getRelatedComponents] failed for "${c.id}":`, err);
    return [];
  }
}
