import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/entitlements";
import { isBillingConfigured } from "@/lib/stripe";
import { upgradeReason } from "@/lib/billing";
import UpgradeButton from "./UpgradeButton";

export const metadata: Metadata = {
  title: "Upgrade",
  description:
    "Contribute components to the catalog and run the spec collector on the gear you own.",
  alternates: { canonical: "/upgrade" },
};

export const dynamic = "force-dynamic";

export default async function UpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  // Billing is dormant until Stripe is configured — behave as if this page was
  // never deployed rather than advertising a plan that cannot be bought.
  if (!isBillingConfigured()) notFound();

  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const reason = upgradeReason(params.from);

  return (
    <div className="max-w-xl mx-auto px-6 py-14">
      <h1
        className="text-3xl font-bold text-pa-text mb-3"
        style={{ fontFamily: "var(--pa-font-display)" }}
      >
        Contribute to the catalog
      </h1>

      {reason && (
        <p className="text-sm text-pa-muted mb-6">{reason}</p>
      )}

      <p className="text-pa-text mb-8" style={{ lineHeight: 1.65 }}>
        The compatibility engine, the full catalog and every explainer are free, and
        stay free. A paid plan covers the work that costs real money to run: adding a
        component pulls its specifications from manufacturer datasheets and bench
        measurements, which means live web search and model calls per submission.
      </p>

      <div className="bg-pa-cream rounded-xl border border-pa-border p-6 mb-8">
        <ul className="text-sm text-pa-text" style={{ lineHeight: 2 }}>
          <li>Add components to the public catalog</li>
          <li>Run the spec collector on gear that isn&rsquo;t listed yet</li>
          <li>Re-collect specs when a manufacturer updates their figures</li>
        </ul>
      </div>

      {viewer.tier === "paid" ? (
        <div>
          <p className="text-pa-text mb-4">
            You&rsquo;re already on the paid plan — thank you.
          </p>
          <Link href="/components/add" className="pa-btn pa-btn-primary" style={{ padding: "14px 28px" }}>
            Add a component
          </Link>
        </div>
      ) : (
        <UpgradeButton signedIn={!!viewer.user} />
      )}

      <p className="text-xs text-pa-muted mt-8" style={{ lineHeight: 1.6 }}>
        Payments are handled by Stripe; card details never reach this site. Cancel any
        time — access continues to the end of the paid period. See our{" "}
        <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.
      </p>
    </div>
  );
}
