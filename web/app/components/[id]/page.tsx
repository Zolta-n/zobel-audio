import type { Metadata } from "next";
import { cache } from "react";
import type { Port } from "@/types";
import { CATEGORY_LABELS, CATEGORY_LABELS_SINGULAR } from "@/types";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getComponentById } from "@/lib/getComponents";
import { fullComponentName } from "@/lib/componentTitle";
import { getViewer, canEditComponent } from "@/lib/entitlements";
import { createServiceClient } from "@/lib/supabase-admin";
import { SPECS_CHECKED_TITLE } from "@/lib/trust";
import GatedNotice from "@/components/GatedNotice";
import { TrackOnMount } from "@/components/Tracking";
import { buildDescription, plainLanguageLines, productJsonLd, jsonLdString } from "@/lib/componentSeo";
import { brandSlug } from "@/lib/brands";
import { getRelatedComponents } from "@/lib/relatedComponents";
import { pairingsForComponent, snapshotName } from "@/lib/pairingData";
import { SITE_URL } from "@/lib/legal";
import { isSupabaseConfigured } from "@/lib/env";

// generateMetadata and the page body both need the component. Cache per request
// so it costs one query, not two.
const loadComponent = cache(getComponentById);

const loadOwnership = cache(async (id: string) => {
  if (!isSupabaseConfigured()) return null;
  const { data } = await createServiceClient()
    .from("components")
    .select("created_by, verified")
    .eq("id", id)
    .single();
  return data;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const component = await loadComponent(id);
  if (!component) return { title: "Component not found" };

  const label = CATEGORY_LABELS_SINGULAR[component.category] ?? "Component";
  const fullName = fullComponentName(component.manufacturer, component.name);
  const title = `${fullName} — ${label} Specifications`;
  const description = buildDescription(component);

  return {
    title,
    description,
    alternates: { canonical: `/components/${component.id}` },
    // A submission awaiting review is visible only to its submitter, so it must
    // not be indexed even if that person shares the URL.
    ...(component.pendingReview ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: "article",
      title,
      description,
      url: `/components/${component.id}`,
      ...(component.imageUrl ? { images: [{ url: component.imageUrl }] } : {}),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Impact descriptions for missing specs */
const UNKNOWN_IMPACT: Record<string, string> = {
  inputImpedanceOhm: "impedance bridging check skipped",
  inputSensitivityVrms: "gain staging check skipped",
  maxInputVrms: "overload check skipped",
  outputImpedanceOhm: "impedance bridging & cable rolloff checks skipped",
  maxOutputVrms: "gain staging check skipped",
  gainDb: "system gain structure check skipped",
  maxVrms: "headphone drive check skipped",
  maxCurrentMa: "headphone drive check skipped",
  nominalImpedanceOhm: "impedance checks skipped",
  sensitivityDb_2_83V_1m: "SPL calculation skipped",
  powerHandlingW: "power handling check skipped",
  minImpedanceOhm: "impedance stability check skipped",
};

type SpecRow = { label: string; value: string | null; unknownImpact?: string };

function PortSpecs({ port }: { port: Port }) {
  const s = (port.specs ?? {}) as Record<string, unknown>;
  const kind = s.kind as string | undefined;
  const specs: SpecRow[] = [];

  const add = (label: string, field: string, format: (v: unknown) => string) => {
    if (s[field] != null) {
      specs.push({ label, value: format(s[field]) });
    } else {
      specs.push({ label, value: null, unknownImpact: UNKNOWN_IMPACT[field] });
    }
  };

  if (kind === "digital_in" || kind === "digital_out") {
    add("Max sample rate", "maxSampleRateKhz", v => `${v} kHz`);
    add("Max bit depth", "maxBitDepth", v => `${v}-bit`);
    const formats = s.formats as string[] | undefined;
    if (formats?.length) specs.push({ label: "Formats", value: formats.map(f => f.toUpperCase()).join(", ") });
  } else if (kind === "line_in") {
    add("Input impedance", "inputImpedanceOhm", v => `${v} Ω`);
    add("Sensitivity", "inputSensitivityVrms", v => `${v} Vrms`);
    add("Max input", "maxInputVrms", v => `${v} Vrms`);
  } else if (kind === "line_out") {
    add("Output impedance", "outputImpedanceOhm", v => `${v} Ω`);
    add("Max output", "maxOutputVrms", v => `${v} Vrms`);
    add("Gain", "gainDb", v => `${v} dB`);
  } else if (kind === "speaker_out") {
    const pw = s.powerW as { ohm: number; watts: number }[] | undefined;
    if (pw?.length) specs.push({ label: "Power", value: pw.map(p => `${p.watts}W @ ${p.ohm}Ω`).join(", ") });
    add("Output impedance", "outputImpedanceOhm", v => `${v} Ω`);
    add("Gain", "gainDb", v => `${v} dB`);
  } else if (kind === "headphone_out") {
    add("Output impedance", "outputImpedanceOhm", v => `${v} Ω`);
    add("Max Vrms", "maxVrms", v => `${v}`);
    add("Max current", "maxCurrentMa", v => `${v} mA`);
    add("Gain", "gainDb", v => `${v} dB`);
  } else if (kind === "headphone_load") {
    add("Impedance", "nominalImpedanceOhm", v => `${v} Ω`);
    const sens = s.sensitivity as { value?: number; unit?: string } | undefined;
    if (sens?.value) specs.push({ label: "Sensitivity", value: `${sens.value} ${sens.unit ?? "dB/mW"}` });
    else specs.push({ label: "Sensitivity", value: null, unknownImpact: "headphone drive check skipped" });
  } else if (kind === "speaker_load") {
    add("Impedance", "nominalImpedanceOhm", v => `${v} Ω`);
    add("Min impedance", "minImpedanceOhm", v => `${v} Ω`);
    add("Sensitivity", "sensitivityDb_2_83V_1m", v => `${v} dB`);
    add("Power handling", "powerHandlingW", v => `${v} W`);
  } else if (kind === "phono_out") {
    const ct = s.cartridgeType as string | undefined;
    if (ct) specs.push({ label: "Type", value: ct.toUpperCase() });
    add("Output", "outputVoltageMv", v => `${v} mV`);
    if (s.internalImpedanceOhm) specs.push({ label: "Internal impedance", value: `${s.internalImpedanceOhm} Ω` });
    if (s.recommendedLoadImpedanceOhm) specs.push({ label: "Rec. load impedance", value: `${Number(s.recommendedLoadImpedanceOhm as number).toLocaleString()} Ω` });
    if (s.recommendedLoadCapacitancePf) specs.push({ label: "Rec. load capacitance", value: `${s.recommendedLoadCapacitancePf} pF` });
  } else if (kind === "phono_in") {
    const ct = s.cartridgeType as string | undefined;
    if (ct) specs.push({ label: "Accepts", value: ct === "both" ? "MM + MC" : ct.toUpperCase() });
    add("Input impedance", "inputImpedanceOhm", v => `${Number(v as number).toLocaleString()} Ω`);
    if (s.inputCapacitancePf) specs.push({ label: "Input capacitance", value: `${s.inputCapacitancePf} pF` });
    add("Gain", "gainDb", v => `${v} dB`);
  }

  if (specs.length === 0) return null;
  return (
    <div className="mt-1 ml-1 text-xs space-y-0.5">
      {specs.map(sp => (
        <div key={sp.label}>
          <span className="text-pa-muted opacity-70">{sp.label}:</span>{" "}
          {sp.value != null ? (
            <span className="text-pa-muted">{sp.value}</span>
          ) : (
            <span className="text-pa-accent" title={sp.unknownImpact}>
              Unknown
              {sp.unknownImpact && (
                <span className="text-pa-accent/70 text-[10px] ml-1">({sp.unknownImpact})</span>
              )}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default async function ComponentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ upgrade?: string | string[] }>;
}) {
  const { id } = await params;
  const [component, viewer, query] = await Promise.all([
    loadComponent(id),
    getViewer(),
    searchParams,
  ]);
  if (!component) notFound();

  // loadComponent already refused rows this viewer may not see, so reaching
  // here with pendingReview means it is their own submission (or they are admin).
  const [row, related] = await Promise.all([loadOwnership(id), getRelatedComponents(component)]);
  const canEdit = !!row && canEditComponent(viewer, row);
  const summary = plainLanguageLines(component);
  const tested = pairingsForComponent(component.id);
  const jsonLd = component.pendingReview
    ? null
    : productJsonLd(component, `${SITE_URL}/components/${component.id}`, buildDescription(component));

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <TrackOnMount event="component_viewed" props={{ category: component.category }} />
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      )}
      {query.upgrade && (
        <div className="mb-6">
          <GatedNotice
            param={query.upgrade}
            componentName={fullComponentName(component.manufacturer, component.name)}
          />
        </div>
      )}

      {component.pendingReview && (
        <div
          className="mb-6 rounded-lg border px-4 py-3 text-sm"
          style={{
            borderColor: "var(--pa-status-warn-border, #d9a706)",
            background: "var(--pa-status-warn-bg, #fdf6e3)",
            color: "var(--pa-text)",
          }}
        >
          <strong>Awaiting review.</strong>{" "}
          {viewer.admin
            ? "This user submission is not public yet — approve it in the admin review queue."
            : "Only you can see this component. It becomes visible to everyone once an editor approves it."}
        </div>
      )}

      {/* Breadcrumb */}
      <nav className="text-sm text-pa-muted mb-6">
        <Link href="/components" className="hover:text-pa-accent-deep underline-offset-2 hover:underline">Components</Link>
        <span className="mx-2">&rsaquo;</span>
        {component.manufacturer && (
          <>
            <span className="mx-2">&rsaquo;</span>
            <Link
              href={`/components/brand/${brandSlug(component.manufacturer)}`}
              className="hover:text-pa-accent-deep underline-offset-2 hover:underline"
            >
              {component.manufacturer}
            </Link>
          </>
        )}
        <span className="mx-2">&rsaquo;</span>
        <span>{CATEGORY_LABELS[component.category]}</span>
        <span className="mx-2">&rsaquo;</span>
        <span className="text-pa-text">{component.name}</span>
      </nav>

      {/* Header */}
      <div className="bg-pa-cream rounded-xl border border-pa-border p-6 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-1">
              {CATEGORY_LABELS[component.category]}
              {component.manufacturer ? ` \u00B7 ${component.manufacturer}` : ""}
            </p>
            <h1 className="text-2xl font-bold text-pa-text mb-2" style={{ fontFamily: "var(--pa-font-display)" }}>{component.name}</h1>
            {component.specsVerified && (
              <p
                className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2 rounded px-2 py-1 border"
                style={{
                  borderColor: "var(--pa-status-ok-border, #4f7942)",
                  background: "var(--pa-status-ok-bg, #eef4ea)",
                  color: "var(--pa-status-ok-text, #2f4a28)",
                }}
                title={SPECS_CHECKED_TITLE}
              >
                <span aria-hidden="true">&#10003;</span> Specs checked
              </p>
            )}
            {summary.length > 0 && (
              <ul className="text-sm text-pa-text mb-2 space-y-0.5">
                {summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            {component.note && (
              <p className="text-sm text-amber-700 bg-amber-50 rounded px-3 py-1.5 border border-amber-200">
                {component.note}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Ports */}
      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {component.inputs.length > 0 && (
          <div className="bg-pa-cream rounded-xl border border-pa-border p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">Inputs</p>
            {component.inputs.map((port, i) => (
              <div key={i} className="mb-3 pb-2 border-b border-pa-border last:border-0 last:mb-0 last:pb-0">
                <div className="flex items-center gap-2 text-sm text-pa-text">
                  <span className="bg-pa-surface text-pa-muted text-xs px-2 py-0.5 rounded uppercase font-medium">
                    {port.domain}
                  </span>
                  <span>{port.connector.toUpperCase()}</span>
                  {port.balanced && <span className="text-xs text-pa-muted">balanced</span>}
                </div>
                <PortSpecs port={port} />
              </div>
            ))}
          </div>
        )}
        {component.outputs.length > 0 && (
          <div className="bg-pa-cream rounded-xl border border-pa-border p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">Outputs</p>
            {component.outputs.map((port, i) => (
              <div key={i} className="mb-3 pb-2 border-b border-pa-border last:border-0 last:mb-0 last:pb-0">
                <div className="flex items-center gap-2 text-sm text-pa-text">
                  <span className="bg-pa-surface text-pa-muted text-xs px-2 py-0.5 rounded uppercase font-medium">
                    {port.domain}
                  </span>
                  <span>{port.connector.toUpperCase()}</span>
                  {port.balanced && <span className="text-xs text-pa-muted">balanced</span>}
                </div>
                <PortSpecs port={port} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Link
          href={`/builder?add=${component.id}`}
          className="pa-btn pa-btn-primary"
        >
          Add to chain &rarr;
        </Link>
        {canEdit && (
          <Link
            href={`/components/${component.id}/edit`}
            className="pa-btn pa-btn-secondary"
          >
            Edit specs
          </Link>
        )}
        {canEdit && viewer.canSubmit && (
          <Link
            href={`/components/${component.id}/recollect`}
            className="pa-btn pa-btn-secondary"
          >
            Re-collect
          </Link>
        )}
        <Link
          href="/components"
          className="pa-btn pa-btn-ghost"
        >
          Back to catalog
        </Link>
      </div>

      {/* Pairing pages this component appears in */}
      {tested.length > 0 && (
        <nav aria-labelledby="pairings-heading" className="mt-10 pt-6 border-t border-pa-border">
          <h2 id="pairings-heading" className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">
            Tested pairings
          </h2>
          <ul className="space-y-1.5 text-sm">
            {tested.map((p) => (
              <li key={p.slug}>
                <Link href={`/pairings/${p.slug}`} className="text-pa-accent-deep hover:underline underline-offset-2">
                  {snapshotName(p.sourceId)} with {snapshotName(p.loadId)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {/* Related models: plain links, server-rendered, for readers and crawlers */}
      {(related.length > 0 || component.manufacturer) && (
        <nav aria-labelledby="related-heading" className="mt-10 pt-6 border-t border-pa-border">
          <h2 id="related-heading" className="text-xs font-bold uppercase tracking-wider text-pa-muted mb-3">
            Related {CATEGORY_LABELS[component.category].toLowerCase()}
          </h2>
          {related.length > 0 && (
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm mb-4">
              {related.map((r) => (
                <li key={r.id}>
                  <Link href={`/components/${r.id}`} className="text-pa-accent-deep hover:underline underline-offset-2">
                    {fullComponentName(r.manufacturer, r.name)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {component.manufacturer && (
            <Link
              href={`/components/brand/${brandSlug(component.manufacturer)}`}
              className="text-sm text-pa-accent-deep hover:underline underline-offset-2"
            >
              All {component.manufacturer} models &rarr;
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
