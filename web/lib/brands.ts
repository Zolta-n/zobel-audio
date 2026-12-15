// Brand slugs for /components/brand/[slug]. Pure; unit-testable.

/** "Bowers & Wilkins" → "bowers-and-wilkins", "Naim Audio" → "naim-audio". */
export function brandSlug(brand: string): string {
  return brand
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export interface BrandSummary {
  slug: string;
  name: string;
  count: number;
}

/** Distinct brands with model counts, sorted by name. Rows without a brand are skipped. */
export function summarizeBrands(rows: { manufacturer?: string | null }[]): BrandSummary[] {
  const bySlug = new Map<string, BrandSummary>();
  for (const r of rows) {
    const name = r.manufacturer?.trim();
    if (!name) continue;
    const slug = brandSlug(name);
    if (!slug) continue;
    const entry = bySlug.get(slug);
    if (entry) entry.count++;
    else bySlug.set(slug, { slug, name, count: 1 });
  }
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}
