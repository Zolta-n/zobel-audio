import { getComponents } from "@/lib/getComponents";
import { getViewer } from "@/lib/entitlements";
import ComponentSearch from "@/components/ComponentSearch";
import GatedNotice from "@/components/GatedNotice";
import Link from "next/link";
import type { Metadata } from "next";
import { summarizeBrands } from "@/lib/brands";

export const metadata: Metadata = {
  title: "Components – specs for every model in the catalogue",
  description:
    "Browse published and measured specifications for amplifiers, DACs, speakers, headphones and turntables, grouped by brand. Check how any of them fit your chain.",
  alternates: { canonical: "/components" },
};

export default async function ComponentsPage({
  searchParams,
}: {
  searchParams: Promise<{ upgrade?: string | string[] }>;
}) {
  const [catalog, viewer, params] = await Promise.all([
    getComponents(),
    getViewer(),
    searchParams,
  ]);
  const brandCount = new Set(catalog.map((c) => c.manufacturer ?? "Other")).size;
  // Rendered on the server as plain links so every brand page (and through it
  // every component) is reachable by crawlers without running the search.
  const brands = summarizeBrands(catalog.filter((c) => !c.pendingReview));

  return (
    <div style={{ minHeight: "calc(100vh - var(--pa-nav-h))" }}>
      {/* Header */}
      <div className="pa-page-header pa-page-header--glow-left" style={{ padding: "44px 56px" }}>
        <div className="pa-container" style={{ position: "relative" }}>
          <div className="pa-kicker" style={{ marginBottom: "14px" }}>
            <span>The Library</span>
          </div>
          <h1 style={{
            fontFamily: "var(--pa-font-display)",
            fontSize: "2.6rem",
            fontWeight: 500,
            color: "var(--pa-text-on-dark)",
            margin: "0 0 10px",
          }}>
            Components
          </h1>
          <p style={{ fontSize: "1.02rem", color: "var(--pa-lede)", margin: 0, fontStyle: "italic" }}>
            {catalog.length} components across {brandCount} brands
            {viewer.canSubmit ? " — or add your own." : "."}
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="pa-container" style={{ padding: "36px 56px 64px", boxSizing: "border-box" }}>
        {params.upgrade && (
          <div style={{ marginBottom: "24px" }}>
            <GatedNotice param={params.upgrade} />
          </div>
        )}
        <ComponentSearch catalog={catalog} canSubmit={viewer.canSubmit} />

        {brands.length > 0 && (
          <nav aria-labelledby="all-brands" style={{ marginTop: "56px", borderTop: "1px solid var(--pa-border)", paddingTop: "28px" }}>
            <h2 id="all-brands" style={{
              fontFamily: "var(--pa-font-display)",
              fontSize: "1.4rem",
              color: "var(--pa-text)",
              margin: "0 0 16px",
            }}>
              All brands
            </h2>
            <ul style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              gap: "6px 20px",
              fontSize: "0.92rem",
            }}>
              {brands.map((b) => (
                <li key={b.slug}>
                  <Link href={`/components/brand/${b.slug}`} style={{ color: "var(--pa-accent2)" }}>
                    {b.name}
                  </Link>{" "}
                  <span style={{ color: "var(--pa-faint)" }}>({b.count})</span>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
