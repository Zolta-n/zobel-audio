import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SITE_NAME, CONTACT_EMAIL, LEGAL_LAST_UPDATED, INDEPENDENCE_STATEMENT } from "@/lib/legal";

export const metadata: Metadata = {
  title: "About & Independence",
  description: `${SITE_NAME} earns nothing from retailers or manufacturers. Verdicts come only from a deterministic engine applied to published and measured specifications.`,
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <LegalPage
      kicker="About"
      title="Independence"
      lede="How this site is funded, and why that cannot change what the engine tells you."
      updated={LEGAL_LAST_UPDATED}
    >
      <div className="pa-notice">
        <strong>{INDEPENDENCE_STATEMENT}</strong>
      </div>

      <h2>No money from retailers or manufacturers</h2>
      <p>
        {SITE_NAME} earns nothing from retailers or manufacturers. There are no affiliate links,
        no sponsored placements and no paid reviews. No manufacturer has any say in the catalogue or
        the engine.
      </p>

      <h2>Where the verdicts come from</h2>
      <p>
        Every verdict comes from a deterministic engine: the same specifications always give the
        same result. It applies fixed electrical rules to published or measured specifications, and
        each value carries a trust level &mdash; <strong>measured</strong> beats{" "}
        <strong>rated</strong>, which beats <strong>estimated</strong>. Where a value is unknown, the
        engine says so and skips the check rather than guessing. Every check is explained in the{" "}
        <Link href="/learn">Learn</Link> section.
      </p>

      <h2>Will it stay free?</h2>
      <p>
        {SITE_NAME} is free today. A paid plan with advanced features may come later. The
        compatibility check, the component catalogue and the Learn pages will stay free.
      </p>

      <h2>Questions</h2>
      <p>
        Spotted a wrong spec, or missing a device? Tell us:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. See also our{" "}
        <Link href="/terms">terms of use</Link> and <Link href="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  );
}
