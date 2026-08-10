import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/legal";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/login",
        "/saved",
        // Account-gated workflow routes: nothing to index, and crawling them
        // would only generate redirects to /login.
        "/components/add",
        "/components/*/edit",
        "/components/*/recollect",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
