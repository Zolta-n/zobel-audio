import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { getViewer } from "@/lib/entitlements";
import { SITE_NAME } from "@/lib/legal";
import { normalizeSource } from "@/lib/waitlist";
import ProWaitlistForm from "./ProWaitlistForm";

export const metadata: Metadata = {
  title: "Pro – coming later",
  description: `${SITE_NAME} Pro will add detailed reports, PDF export, unlimited saved chains, upgrade suggestions and chain comparison. The free version stays free. Join the waitlist.`,
  alternates: { canonical: "/pro" },
};

const FEATURES = [
  "Detailed reports for each check (headroom, the reasoning behind each number)",
  "PDF and shareable reports",
  "Unlimited saved chains",
  "Upgrade suggestions (“which amp fixes this warning?”)",
  "Comparison of several chains side by side",
];

export default async function ProPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const source = normalizeSource(typeof params.source === "string" ? params.source : undefined);

  return (
    <LegalPage
      kicker="Pro"
      title={`${SITE_NAME} Pro – coming later`}
      lede="The free version stays free. Pro adds depth for people who want more from each check."
    >
      <h2>Planned features</h2>
      <ul>
        {FEATURES.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <p>
        The compatibility check, the catalogue and the <Link href="/learn">Learn</Link> pages stay
        free. See <Link href="/about">how {SITE_NAME} is funded</Link>.
      </p>

      <h2>Join the waitlist</h2>
      <ProWaitlistForm defaultEmail={viewer.user?.email ?? ""} source={source} />
    </LegalPage>
  );
}
