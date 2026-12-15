import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { fullComponentName } from "@/lib/componentTitle";
import { brandSlug } from "@/lib/brands";
import { getExplainer } from "@/lib/explainers";
import { jsonLdString } from "@/lib/componentSeo";
import { TrackOnMount } from "@/components/Tracking";
import {
  answerSentence,
  pairingSlug,
  usedSpecs,
  PAIR_CONTEXT,
  type PairComponent,
} from "@/lib/pairings";
import { PAIRINGS, getPairingEntry, loadLivePairing } from "@/lib/pairingData";
import BuilderButton from "../BuilderButton";

// Statically generated from web/data/pairings.json; revalidated daily so spec
// fixes in the catalogue show up. Slugs outside the list 404.
export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return PAIRINGS.pairs.map((p) => ({ slug: p.slug }));
}

const load = cache(async (slug: string) => {
  const entry = getPairingEntry(slug);
  if (!entry) return null;
  return loadLivePairing(entry);
});

const nameOf = (c: PairComponent) => fullComponentName(c.manufacturer, c.name);

function question(source: PairComponent, target: PairComponent): string {
  return `Can the ${nameOf(source)} drive the ${nameOf(target)}?`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return { title: "Pairing not found" };
  const answer = answerSentence(p.ev, p.source, p.load);
  const title = `${nameOf(p.source)} with ${nameOf(p.load)}: compatibility check`;
  return {
    title,
    description: answer.length <= 160 ? answer : `${answer.slice(0, 157)}…`,
    alternates: { canonical: `/pairings/${slug}` },
    // A pair whose specs became incomplete stays reachable but is not indexed.
    ...(p.ev.complete ? {} : { robots: { index: false, follow: true } }),
    openGraph: { type: "article", title, description: answer, url: `/pairings/${slug}` },
  };
}

const VERDICT_STYLE: Record<string, string> = {
  pass: "bg-green-50 border-green-200 text-green-800",
  info: "bg-pa-surface border-pa-border text-pa-accent-deep",
  warn: "bg-amber-50 border-amber-200 text-amber-800",
  fail: "bg-red-50 border-red-200 text-red-800",
};
const VERDICT_WORD: Record<string, string> = { pass: "Pass", info: "Note", warn: "Warning", fail: "Fail" };

function VerdictTag({ verdict }: { verdict: string }) {
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${VERDICT_STYLE[verdict] ?? ""}`}>
      {VERDICT_WORD[verdict] ?? verdict}
    </span>
  );
}

export default async function PairingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();
  const { entry, source, load: target, ev, alternatives } = p;

  const h1 = question(source, target);
  const answer = answerSentence(ev, source, target);
  const loadWord = ev.kind === "speaker" ? "speakers" : "headphones";
  const specs = usedSpecs(ev.kind, source, target);
  const pairSlugs = new Set(PAIRINGS.pairs.map((x) => x.slug));

  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      { "@type": "Question", name: h1, acceptedAnswer: { "@type": "Answer", text: answer } },
    ],
  };

  return (
    <article className="max-w-3xl mx-auto px-6 py-10">
      <TrackOnMount event="pairing_viewed" props={{ verdict: ev.verdict, kind: ev.kind }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faq) }} />

      <nav className="text-sm text-pa-muted mb-6">
        <Link href="/pairings" className="hover:text-pa-accent-deep underline-offset-2 hover:underline">Pairings</Link>
        <span className="mx-2">&rsaquo;</span>
        <span className="text-pa-text">{nameOf(source)} + {nameOf(target)}</span>
      </nav>

      {/* 1–2. The question and the answer */}
      <header className="bg-pa-cream rounded-xl border border-pa-border p-6 mb-6">
        <h1 className="text-2xl font-bold text-pa-text mb-3" style={{ fontFamily: "var(--pa-font-display)" }}>{h1}</h1>
        <p className="flex items-start gap-3 text-base text-pa-text">
          <VerdictTag verdict={ev.verdict} />
          <span>{answer}</span>
        </p>
        {!ev.complete && (
          <p className="mt-3 text-sm text-amber-800">
            Some specs for this pair are no longer complete, so not every check below could be calculated.
          </p>
        )}
      </header>

      {/* 3. Assumptions */}
      <section className="mb-6 text-sm text-pa-muted">
        <h2 className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-2">Listening assumptions</h2>
        <p>
          {ev.kind === "speaker" ? (
            <>
              {PAIR_CONTEXT.targetSplDb} dB average level with {PAIR_CONTEXT.crestFactorDb} dB peaks
              ({PAIR_CONTEXT.targetSplDb + PAIR_CONTEXT.crestFactorDb} dB), listening from {PAIR_CONTEXT.distanceM} m,
              no room gain, 3 m of 12 AWG speaker cable.
            </>
          ) : (
            <>
              {PAIR_CONTEXT.targetSplDb} dB average level with {PAIR_CONTEXT.crestFactorDb} dB peaks
              ({PAIR_CONTEXT.targetSplDb + PAIR_CONTEXT.crestFactorDb} dB at the ear).
            </>
          )}{" "}
          The result changes with your room and how loud you listen; try your own numbers in the{" "}
          <Link href={`/builder?pair=${slug}`} className="underline underline-offset-2">builder</Link>.
        </p>
      </section>

      {/* 4. Each check */}
      <section className="mb-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">The checks</h2>
        <ul className="border border-pa-border rounded-lg overflow-hidden bg-pa-cream/50">
          {ev.checks.map((c) => {
            const explainer = getExplainer(c.id);
            return (
              <li key={c.id} className="px-4 py-3 border-b border-pa-border/50 last:border-0 text-sm">
                <div className="flex items-center gap-2 mb-1">
                  <VerdictTag verdict={c.verdict} />
                  <span className="font-medium text-pa-text">{c.label}</span>
                  {c.value != null && (
                    <span className="text-xs text-pa-muted tabular-nums">
                      {c.value} {c.unit === "x" ? "×" : c.unit ?? ""}
                      {c.threshold != null && <> (limit {c.threshold} {c.unit === "x" ? "×" : c.unit ?? ""})</>}
                    </span>
                  )}
                </div>
                <p className="text-pa-muted">{c.explanation}</p>
                {explainer && (
                  <Link href={`/learn/${explainer.slug}`} className="text-xs text-pa-accent-deep underline-offset-2 hover:underline">
                    How {explainer.label.toLowerCase()} is calculated &rarr;
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 5. Key specs side by side, with trust levels */}
      <section className="mb-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">Specs these checks used</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {(["source", "load"] as const).map((side) => {
            const comp = side === "source" ? source : target;
            const trust = entry.trust[side] ?? {};
            return (
              <div key={side} className="bg-pa-cream rounded-xl border border-pa-border p-4">
                <Link href={`/components/${comp.id}`} className="font-semibold text-pa-text hover:underline underline-offset-2">
                  {nameOf(comp)}
                </Link>
                <dl className="mt-2 text-sm space-y-1">
                  {specs.filter((s) => s.side === side).map((s) => (
                    <div key={s.metaKey} className="flex justify-between gap-3">
                      <dt className="text-pa-muted">{s.label}</dt>
                      <dd className="text-pa-text text-right">
                        {s.value}
                        {trust[s.metaKey] && (
                          <span className="ml-2 text-[10px] uppercase tracking-wider text-pa-muted">{trust[s.metaKey]}</span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-pa-muted">
          Trust levels: <strong>measured</strong> beats <strong>rated</strong>, which beats <strong>estimated</strong>.
        </p>
      </section>

      {/* 6. Alternatives */}
      {alternatives.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">
            {ev.verdict === "pass"
              ? `Other ${loadWord} the ${nameOf(source)} drives well`
              : `Amplifiers in a similar price range that pass with the ${nameOf(target)}`}
          </h2>
          <ul className="space-y-1.5 text-sm">
            {alternatives.map((alt) => {
              const altSlug = ev.verdict === "pass" ? pairingSlug(source.id, alt.id) : pairingSlug(alt.id, target.id);
              return (
                <li key={alt.id}>
                  <Link href={`/components/${alt.id}`} className="text-pa-accent-deep hover:underline underline-offset-2">
                    {nameOf(alt)}
                  </Link>
                  {pairSlugs.has(altSlug) && (
                    <>
                      {" · "}
                      <Link href={`/pairings/${altSlug}`} className="text-pa-muted hover:underline underline-offset-2">
                        see the pairing
                      </Link>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 7. Builder */}
      <div className="flex flex-wrap gap-3 mb-8">
        <BuilderButton slug={slug} verdict={ev.verdict} />
        <Link href="/pairings" className="pa-btn pa-btn-ghost">All pairings</Link>
      </div>

      <p className="text-sm text-pa-muted">
        More from{" "}
        {source.manufacturer && (
          <Link href={`/components/brand/${brandSlug(source.manufacturer)}`} className="underline underline-offset-2">
            {source.manufacturer}
          </Link>
        )}
        {source.manufacturer && target.manufacturer && source.manufacturer !== target.manufacturer && " and "}
        {target.manufacturer && target.manufacturer !== source.manufacturer && (
          <Link href={`/components/brand/${brandSlug(target.manufacturer)}`} className="underline underline-offset-2">
            {target.manufacturer}
          </Link>
        )}
        . Verdicts are computed by the engine from published specs; see{" "}
        <Link href="/about" className="underline underline-offset-2">how this works</Link>.
      </p>
    </article>
  );
}
