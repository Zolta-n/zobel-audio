import type { MetadataRoute } from "next";
import { EXPLAINER_SLUGS } from "@/lib/explainers";
import { getPublicCatalogEntries } from "@/lib/publicCatalog";
import { SITE_URL } from "@/lib/legal";

// Revalidate daily: the catalogue changes when components are added or
// approved, which is far more often than a deploy.
export const revalidate = 86400;

/**
 * Static pages, every /learn explainer, and every publicly visible component.
 *
 * Only pages worth indexing appear here — account and workflow routes
 * (/login, /saved, /components/add, …) are excluded, and also disallowed in
 * robots.ts.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/builder`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/components`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/learn`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/disclosure`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const learnRoutes: MetadataRoute.Sitemap = EXPLAINER_SLUGS.map((slug) => ({
    url: `${SITE_URL}/learn/${slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const components = await getPublicCatalogEntries();
  const componentRoutes: MetadataRoute.Sitemap = components.map((c) => ({
    url: `${SITE_URL}/components/${c.id}`,
    lastModified: c.updatedAt ?? now,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...learnRoutes, ...componentRoutes];
}
