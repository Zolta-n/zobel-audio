import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getPublicCatalogEntries, type PublicCatalogEntry } from "@/lib/publicCatalog";
import { brandSlug } from "@/lib/brands";
import { pairingsForBrand, snapshotName } from "@/lib/pairingData";
import { fullComponentName } from "@/lib/componentTitle";
import { CATEGORY_LABELS, CATEGORY_ORDER, type ComponentCategory } from "@/types";

// Server-rendered, cached for a day like the sitemap. Paths are rendered on
// first visit (empty generateStaticParams), not at build time.
export const revalidate = 86400;

export function generateStaticParams() {
  return [];
}

const loadBrand = cache(async (slug: string) => {
  const all = await getPublicCatalogEntries();
  const models = all.filter((c) => c.manufacturer && brandSlug(c.manufacturer) === slug);
  if (models.length === 0) return null;
  return { name: models[0]!.manufacturer!, models };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = await loadBrand(slug);
  if (!brand) return { title: "Brand not found" };
  const n = brand.models.length;
  return {
    title: `${brand.name} components – specs and compatibility`,
    description: `Specifications for ${n} ${brand.name} model${n === 1 ? "" : "s"}. Check impedance, power and gain matching against the rest of your audio chain.`,
    alternates: { canonical: `/components/brand/${slug}` },
  };
}

function groupByCategory(models: PublicCatalogEntry[]) {
  const groups = new Map<string, PublicCatalogEntry[]>();
  for (const m of models) {
    const list = groups.get(m.category) ?? [];
    list.push(m);
    groups.set(m.category, list);
  }
  const order = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c as ComponentCategory);
    return i === -1 ? 99 : i;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => order(a) - order(b))
    .map(([category, list]) => ({
      category,
      list: list.sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await loadBrand(slug);
  if (!brand) notFound();
  const groups = groupByCategory(brand.models);
  const pairings = pairingsForBrand(slug);

  return (
    <div style={{ minHeight: "calc(100vh - var(--pa-nav-h))" }}>
      <div className="pa-page-header pa-page-header--glow-left" style={{ padding: "44px 56px" }}>
        <div className="pa-container" style={{ position: "relative" }}>
          <div className="pa-kicker" style={{ marginBottom: "14px" }}>
            <span>
              <Link href="/components" style={{ color: "inherit" }}>Components</Link> &rsaquo; Brand
            </span>
          </div>
          <h1 style={{
            fontFamily: "var(--pa-font-display)",
            fontSize: "2.6rem",
            fontWeight: 500,
            color: "var(--pa-text-on-dark)",
            margin: "0 0 10px",
          }}>
            {brand.name}
          </h1>
          <p style={{ fontSize: "1.02rem", color: "var(--pa-lede)", margin: 0, fontStyle: "italic" }}>
            {brand.models.length} model{brand.models.length === 1 ? "" : "s"} in the catalogue
          </p>
        </div>
      </div>

      <div className="pa-container" style={{ padding: "36px 56px 64px", boxSizing: "border-box" }}>
        {groups.map(({ category, list }) => (
          <section key={category} style={{ marginBottom: "36px" }}>
            <h2 style={{
              fontFamily: "var(--pa-font-display)",
              fontSize: "1.4rem",
              color: "var(--pa-text)",
              borderBottom: "1px solid var(--pa-border)",
              paddingBottom: "10px",
              margin: "0 0 14px",
            }}>
              {CATEGORY_LABELS[category as ComponentCategory] ?? category}
            </h2>
            <ul style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "8px 24px",
            }}>
              {list.map((m) => (
                <li key={m.id}>
                  <Link href={`/components/${m.id}`} style={{ color: "var(--pa-accent2)" }}>
                    {fullComponentName(m.manufacturer, m.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {pairings.length > 0 && (
          <section style={{ marginBottom: "36px" }}>
            <h2 style={{
              fontFamily: "var(--pa-font-display)",
              fontSize: "1.4rem",
              color: "var(--pa-text)",
              borderBottom: "1px solid var(--pa-border)",
              paddingBottom: "10px",
              margin: "0 0 14px",
            }}>
              Tested pairings
            </h2>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "6px" }}>
              {pairings.map((p) => (
                <li key={p.slug}>
                  <Link href={`/pairings/${p.slug}`} style={{ color: "var(--pa-accent2)" }}>
                    {snapshotName(p.sourceId)} with {snapshotName(p.loadId)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p style={{ marginTop: "40px" }}>
          <Link href="/components" style={{ color: "var(--pa-accent2)" }}>&larr; All brands</Link>
          {" · "}
          <Link href="/builder" style={{ color: "var(--pa-accent2)" }}>Check a chain &rarr;</Link>
        </p>
      </div>
    </div>
  );
}
