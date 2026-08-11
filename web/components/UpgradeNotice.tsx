import Link from "next/link";
import { upgradeReason } from "@/lib/billing";
import { isBillingConfigured } from "@/lib/stripe";

/**
 * Explains why a free user was bounced off a paid route.
 *
 * The `?upgrade=` redirects in components/add and components/[id]/recollect
 * predate any billing UI, so until now they dropped the user on a page with no
 * indication of what had happened. Renders nothing for an absent or
 * unrecognised param, and links to /upgrade only when billing is actually
 * configured — otherwise that link would lead to a 404.
 */
export default function UpgradeNotice({ param }: { param?: string | null }) {
  const reason = upgradeReason(param);
  if (!reason) return null;

  return (
    <div
      className="rounded-lg border px-4 py-3 text-sm"
      style={{
        borderColor: "var(--pa-status-warn-border, #d9a706)",
        background: "var(--pa-status-warn-bg, #fdf6e3)",
        color: "var(--pa-text)",
      }}
    >
      {reason}{" "}
      {isBillingConfigured() ? (
        <Link href={`/upgrade?from=${encodeURIComponent(param!)}`}>See what a plan includes</Link>
      ) : (
        <>Paid plans aren&rsquo;t open yet — everything else on the site stays available.</>
      )}
    </div>
  );
}
