import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  EXPLAINER_SLUGS,
  TIER_LABELS,
  getExplainer,
  type ExplainerTier,
} from "@/lib/explainers";
import { FIGURES } from "@/components/figures";
import Equation from "@/components/Equation";
import { LearnReadSentinel } from "@/components/Tracking";

const TIER_ORDER: ExplainerTier[] = ["simple", "theory", "expert"];

export function generateStaticParams() {
  return EXPLAINER_SLUGS.map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const entry = getExplainer(id);
  // Bare titles: the root layout's title template appends the brand. Repeating
  // it here rendered "Damping Factor — Phon.Audio | Phon.Audio".
  if (!entry) return { title: "Not found" };
  return {
    title: entry.label,
    description: entry.summary,
    alternates: { canonical: `/learn/${entry.slug}` },
  };
}

export default async function LearnParameterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const entry = getExplainer(id);
  if (!entry) notFound();

  const Figure = FIGURES[entry.slug];

  return (
    <article
      style={{
        maxWidth: "720px",
        margin: "0 auto",
        padding: "56px 24px 80px",
      }}
    >
      {/* Breadcrumb */}
      <Link
        href="/learn"
        style={{
          color: "var(--pa-muted)",
          textDecoration: "none",
          fontSize: "0.8rem",
          letterSpacing: "0.05em",
          fontFamily: "var(--pa-font-ui)",
        }}
      >
        ← All parameters
      </Link>

      {/* Group eyebrow */}
      <p
        style={{
          marginTop: "28px",
          color: "var(--pa-accent)",
          fontSize: "0.78rem",
          fontWeight: 600,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          fontFamily: "var(--pa-font-ui)",
        }}
      >
        {entry.group}
      </p>

      {/* Title */}
      <h1
        style={{
          fontFamily: "var(--font-playfair), Georgia, serif",
          fontSize: "2.4rem",
          lineHeight: 1.1,
          color: "var(--pa-text)",
          margin: "6px 0 14px",
        }}
      >
        {entry.label}
      </h1>

      <p
        style={{
          fontFamily: "var(--font-lora), Georgia, serif",
          fontSize: "1.15rem",
          lineHeight: 1.5,
          color: "var(--pa-muted)",
          marginBottom: "44px",
        }}
      >
        {entry.summary}
      </p>

      {/* Tiers */}
      {TIER_ORDER.map((tier) => (
        <section key={tier} style={{ marginBottom: "36px" }}>
          <h2
            style={{
              fontFamily: "var(--pa-font-ui)",
              fontSize: "0.82rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "var(--pa-accent2)",
              borderBottom: "1px solid var(--pa-border)",
              paddingBottom: "8px",
              marginBottom: "14px",
            }}
          >
            {TIER_LABELS[tier]}
          </h2>

          {tier === "expert" && Figure && (
            <figure
              style={{
                margin: "0 0 20px",
                padding: "24px 16px 12px",
                background: "var(--pa-cream)",
                border: "1px solid var(--pa-border)",
                borderRadius: "var(--pa-radius-lg)",
              }}
            >
              <Figure />
            </figure>
          )}

          <p
            style={{
              fontFamily: "var(--font-lora), Georgia, serif",
              fontSize: "1.05rem",
              lineHeight: 1.7,
              color: "var(--pa-text)",
            }}
          >
            {entry[tier]}
          </p>

          {tier === "expert" &&
            entry.equations?.map((eq) => (
              <Equation key={eq.caption} mathml={eq.mathml} caption={eq.caption} />
            ))}
        </section>
      ))}

      {/* Fires learn_read once the reader reaches the end of the article */}
      <LearnReadSentinel slug={entry.slug} />

      {/* CTA back to the tool */}
      <div
        style={{
          marginTop: "52px",
          paddingTop: "28px",
          borderTop: "1px solid var(--pa-border)",
        }}
      >
        <Link
          href="/builder"
          style={{
            background: "var(--pa-accent)",
            color: "#fff",
            padding: "11px 24px",
            borderRadius: "var(--pa-radius-sm)",
            textDecoration: "none",
            fontSize: "0.9rem",
            fontWeight: 500,
            fontFamily: "var(--pa-font-ui)",
            letterSpacing: "0.04em",
          }}
        >
          Check this in your chain →
        </Link>
      </div>
    </article>
  );
}
