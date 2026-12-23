// Pairing pages: pure logic shared by the selection script
// (scripts/select-pairings.mjs), the /pairings pages and the tests.
//
// Relative imports only (no `@/`, no `server-only`), so it runs under the
// repo-root test suite and plain `node --import tsx`.
//
// Everything a pairing page says is computed here from the engine's result
// and the components' own specs. Nothing is estimated beyond what the engine
// itself computes.

import { evaluateChain } from "../../src/engine/index";
import type { Chain, Component, ListeningContext } from "../../src/types";
import type { SystemReport, LinkReport } from "../../src/engine/index";
import type { CheckResult } from "../../src/engine/checkResult";
import { CABLE_BY_ID, CABLE_SUGGESTION } from "../types";

export type PairKind = "speaker" | "headphone";
export type PairVerdict = "pass" | "warn" | "fail";

/** The builder's defaults (ChainBuilder.tsx), stated on every pairing page. */
export const PAIR_CONTEXT: Required<ListeningContext> = {
  targetSplDb: 85,
  crestFactorDb: 15,
  distanceM: 3,
  roomGainDb: 0,
};

/** Checks each kind of link must compute for a pair to count as complete. */
export const REQUIRED_CHECKS: Record<PairKind, string[]> = {
  speaker: ["speaker_power_headroom", "impedance_stability", "damping_factor", "power_handling"],
  headphone: ["headphone_drive", "headphone_output_impedance"],
};

/** A component as the engine and the pages need it. */
export interface PairComponent {
  id: string;
  name: string;
  category: Component["category"];
  manufacturer?: string | null;
  inputs: Component["inputs"];
  outputs: Component["outputs"];
}

// ---------------------------------------------------------------------------
// Slugs
// ---------------------------------------------------------------------------

/** `<source-id>--<load-id>`, always source → load. */
export function pairingSlug(sourceId: string, loadId: string): string {
  return `${sourceId}--${loadId}`;
}

/** Inverse of pairingSlug. Component ids never contain "--". */
export function parsePairingSlug(slug: string): { sourceId: string; loadId: string } | null {
  const parts = slug.split("--");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!/^[a-z0-9-]+$/.test(parts[0]) || !/^[a-z0-9-]+$/.test(parts[1])) return null;
  return { sourceId: parts[0], loadId: parts[1] };
}

// ---------------------------------------------------------------------------
// Pair kind and the chain the builder would build
// ---------------------------------------------------------------------------

const hasOut = (c: PairComponent, kind: string) =>
  (c.outputs ?? []).some((p) => (p.specs as { kind?: string } | undefined)?.kind === kind);
const hasIn = (c: PairComponent, kind: string) =>
  (c.inputs ?? []).some((p) => (p.specs as { kind?: string } | undefined)?.kind === kind);

const SPEAKER_SOURCES = new Set(["integrated", "power_amp", "tube_amp_pp", "tube_amp_se"]);
const HEADPHONE_SOURCES = new Set(["headphone_amp", "integrated", "dac"]);

/**
 * "speaker" for an amp with speaker outputs + a passive speaker (speaker_load
 * input); "headphone" for a headphone amp, or an integrated/DAC with a
 * headphone output, + headphones. Otherwise null.
 */
export function pairKind(source: PairComponent, load: PairComponent): PairKind | null {
  if (
    SPEAKER_SOURCES.has(source.category) && load.category === "speaker" &&
    hasOut(source, "speaker_out") && hasIn(load, "speaker_load")
  ) return "speaker";
  if (
    HEADPHONE_SOURCES.has(source.category) && load.category === "headphone" &&
    hasOut(source, "headphone_out") && hasIn(load, "headphone_load")
  ) return "headphone";
  return null;
}

/**
 * Cable the builder pre-selects between these two categories
 * (lib/cableSuggest, which only refines this rule for line/digital links —
 * never for the amp → speaker/headphone pairs evaluated here). Using the same
 * one keeps the damping factor, and so every number, identical to the builder.
 */
export function suggestedCableId(sourceCategory: string, loadCategory: string): string {
  return CABLE_SUGGESTION[`${sourceCategory}->${loadCategory}`] ?? "xlr-1m";
}

export function pairChain(source: PairComponent, load: PairComponent): Chain {
  const cable = CABLE_BY_ID[suggestedCableId(source.category, load.category)]?.cable ?? undefined;
  const asComponent = (c: PairComponent): Component => ({
    id: c.id, name: c.name, category: c.category, inputs: c.inputs ?? [], outputs: c.outputs ?? [],
  });
  return {
    context: PAIR_CONTEXT,
    nodes: [
      { component: asComponent(source), ...(cable ? { cableToNext: cable as Chain["nodes"][number]["cableToNext"] } : {}) },
      { component: asComponent(load) },
    ],
  };
}

// ---------------------------------------------------------------------------
// Evaluation and completeness
// ---------------------------------------------------------------------------

export interface PairEvaluation {
  kind: PairKind;
  report: SystemReport;
  link: LinkReport;
  /** The link's own checks, in engine order. */
  checks: CheckResult[];
  verdict: PairVerdict;
  /** Every required check computed a value (no missing-spec result). */
  complete: boolean;
  /** Required checks that couldn't be computed. */
  incompleteChecks: string[];
}

/** A check that returned the engine's "spec missing" result. */
export function isIncomplete(r: CheckResult): boolean {
  return r.verdict === "info" && r.value === undefined && r.threshold === undefined;
}

export function evaluatePair(source: PairComponent, load: PairComponent): PairEvaluation | null {
  const kind = pairKind(source, load);
  if (!kind) return null;
  const report = evaluateChain(pairChain(source, load));
  const link = report.links[0];
  if (!link || link.domain !== kind) return null;

  const required = REQUIRED_CHECKS[kind];
  const incompleteChecks = required.filter((id) => {
    const r = link.results.find((x) => x.id === id);
    return !r || isIncomplete(r);
  });
  const broken = link.results.some((r) => r.id === "spec_kind_mismatch" || r.id === "no_link");
  const verdict: PairVerdict =
    link.verdict === "fail" ? "fail" : link.verdict === "warn" ? "warn" : "pass";

  return {
    kind,
    report,
    link,
    checks: link.results,
    verdict,
    complete: incompleteChecks.length === 0 && !broken,
    incompleteChecks,
  };
}

// ---------------------------------------------------------------------------
// The one-sentence answer
// ---------------------------------------------------------------------------

const n1 = (x: number) => (Math.round(x * 10) / 10).toString();
const n0 = (x: number) => Math.round(x).toString();
const byId = (checks: CheckResult[], id: string) => checks.find((c) => c.id === id);

function portSpecs(c: PairComponent, side: "inputs" | "outputs", kind: string): Record<string, unknown> {
  const p = (c[side] ?? []).find((x) => (x.specs as { kind?: string } | undefined)?.kind === kind);
  return (p?.specs ?? {}) as Record<string, unknown>;
}

/**
 * One sentence answering the H1 question from the overall verdict and the
 * check that decided it.
 */
export function answerSentence(ev: PairEvaluation, source: PairComponent, load: PairComponent): string {
  const { checks, verdict } = ev;
  const ctx = `${PAIR_CONTEXT.targetSplDb} dB average from ${PAIR_CONTEXT.distanceM} m`;
  const peak = PAIR_CONTEXT.targetSplDb + PAIR_CONTEXT.crestFactorDb;

  if (ev.kind === "speaker") {
    const head = byId(checks, "speaker_power_headroom");
    const stab = byId(checks, "impedance_stability");
    const damp = byId(checks, "damping_factor");
    const handling = byId(checks, "power_handling");
    const spk = portSpecs(load, "inputs", "speaker_load");
    const amp = portSpecs(source, "outputs", "speaker_out");

    if (verdict === "fail") {
      if (stab?.verdict === "fail") {
        return `Not safely: the speaker dips to ${stab.value} Ω, but the amp is only rated down to ${stab.threshold} Ω.`;
      }
      if (head?.verdict === "fail" && head.value !== undefined && handling?.value !== undefined) {
        const needW = handling.value / Math.pow(10, head.value / 10);
        return `No: it needs about ${n0(needW)} W for ${peak} dB peaks at ${PAIR_CONTEXT.distanceM} m, but the amp gives about ${handling.value} W into ${spk.nominalImpedanceOhm} Ω.`;
      }
      return `No: at least one check fails for this pair, see the details below.`;
    }

    if (verdict === "warn") {
      if (head?.verdict === "warn" && head.explanation.includes("below the amp's lowest rated load")) {
        const lowest = Math.min(...((amp.powerW as { ohm: number }[] | undefined) ?? []).map((p) => p.ohm));
        return `Probably, but the speaker's ${spk.nominalImpedanceOhm} Ω load is below the amp's lowest rated load (${lowest} Ω), so the power figure is optimistic.`;
      }
      if (head?.verdict === "warn" && head.value !== undefined) {
        return `Only just: about ${n1(head.value)} dB of headroom at ${ctx}, which is marginal for dynamic peaks.`;
      }
      if (damp?.verdict === "warn") {
        return `It drives it, but bass control is loose: the damping factor is only about ${damp.value}.`;
      }
      if (handling?.verdict === "warn") {
        return `It drives it at moderate levels, but the amp is far below the speaker's ${spk.powerHandlingW} W rating, so avoid pushing it into clipping.`;
      }
      const conn = byId(checks, "connector_match");
      if (conn?.verdict === "warn") return `Yes electrically, but the connectors differ, so you need an adapter or a different cable.`;
      return `Mostly: one check needs attention, see the details below.`;
    }

    if (head?.value !== undefined && head.verdict === "info") {
      return `Yes, easily: about ${n1(head.value)} dB of headroom at ${ctx}, far more power than it needs.`;
    }
    return `Yes, with about ${n1(head?.value ?? 0)} dB of headroom at ${ctx}.`;
  }

  // headphone
  const drive = byId(checks, "headphone_drive");
  const zout = byId(checks, "headphone_output_impedance");
  const hp = portSpecs(load, "inputs", "headphone_load");
  const amp = portSpecs(source, "outputs", "headphone_out");
  const hpZ = Number(hp.nominalImpedanceOhm);
  const vNeed = drive?.value;
  const iNeed = vNeed !== undefined && hpZ > 0 ? (vNeed / hpZ) * 1000 : undefined;
  const need = vNeed !== undefined && iNeed !== undefined
    ? `${vNeed < 1 ? vNeed.toFixed(2) : n1(vNeed)} V / ${iNeed < 10 ? iNeed.toFixed(1) : n0(iNeed)} mA`
    : null;

  if (verdict === "fail") {
    if (drive?.verdict === "fail" && need) {
      const limit = vNeed! > Number(amp.maxVrms) ? "voltage" : "current";
      return `No: it needs ${need} for ${peak} dB peaks, but the amp runs out of ${limit} (${amp.maxVrms} V / ${amp.maxCurrentMa} mA).`;
    }
    if (zout?.verdict === "fail") {
      return `It has the power, but its output impedance is too high: the headphones are only ${zout.value}× the amp's output impedance, so expect audible tonal shifts.`;
    }
    return `No: at least one check fails for this pair, see the details below.`;
  }
  if (verdict === "warn") {
    if (zout?.verdict === "warn") {
      return `Yes, with a caveat: the headphones are ${zout.value}× the amp's output impedance (aim for 8× or more), so the tonal balance may shift slightly.`;
    }
    return `Mostly: one check needs attention, see the details below.`;
  }
  return need
    ? `Yes: it needs ${need} for ${peak} dB peaks, well within the amp's ${amp.maxVrms} V / ${amp.maxCurrentMa} mA.`
    : `Yes, every check passes.`;
}

// ---------------------------------------------------------------------------
// Key specs the checks used, with their trust level
// ---------------------------------------------------------------------------

export type Trust = "measured" | "rated" | "estimated";

/** Catalog field_meta confidence → the three levels shown to users. */
export function trustLevel(confidence: string | undefined | null): Trust | null {
  if (!confidence) return null;
  if (confidence === "measured") return "measured";
  if (confidence === "rated") return "rated";
  return "estimated"; // derived, estimated_typical, inferred
}

export interface UsedSpec {
  /** Which side the value belongs to. */
  side: "source" | "load";
  label: string;
  value: string;
  /** Key into the catalog's field_meta, e.g. "inputs.0.minImpedanceOhm". */
  metaKey: string;
}

function portIndex(c: PairComponent, side: "inputs" | "outputs", kind: string): number {
  return (c[side] ?? []).findIndex((x) => (x.specs as { kind?: string } | undefined)?.kind === kind);
}

/** Only the fields this link's checks read, formatted, in display order. */
export function usedSpecs(kind: PairKind, source: PairComponent, load: PairComponent): UsedSpec[] {
  const out: UsedSpec[] = [];
  const push = (side: "source" | "load", label: string, v: unknown, key: string, fmt: (v: never) => string) => {
    if (v === undefined || v === null) return;
    out.push({ side, label, value: fmt(v as never), metaKey: key });
  };
  if (kind === "speaker") {
    const ai = portIndex(source, "outputs", "speaker_out");
    const si = portIndex(load, "inputs", "speaker_load");
    const a = portSpecs(source, "outputs", "speaker_out");
    const s = portSpecs(load, "inputs", "speaker_load");
    push("source", "Power", a.powerW, `outputs.${ai}.powerW`, (v: { ohm: number; watts: number }[]) =>
      [...v].sort((x, y) => y.ohm - x.ohm).map((p) => `${p.watts} W into ${p.ohm} Ω`).join(", "));
    push("source", "Rated minimum load", a.ratedMinImpedanceOhm, `outputs.${ai}.ratedMinImpedanceOhm`, (v: number) => `${v} Ω`);
    push("source", "Output impedance", a.outputImpedanceOhm, `outputs.${ai}.outputImpedanceOhm`, (v: number) => `${v} Ω`);
    push("load", "Nominal impedance", s.nominalImpedanceOhm, `inputs.${si}.nominalImpedanceOhm`, (v: number) => `${v} Ω`);
    push("load", "Minimum impedance", s.minImpedanceOhm, `inputs.${si}.minImpedanceOhm`, (v: number) => `${v} Ω`);
    push("load", "Sensitivity", s.sensitivityDb_2_83V_1m, `inputs.${si}.sensitivityDb_2_83V_1m`, (v: number) => `${v} dB (2.83 V / 1 m)`);
    push("load", "Power handling", s.powerHandlingW, `inputs.${si}.powerHandlingW`, (v: number) => `${v} W`);
  } else {
    const ai = portIndex(source, "outputs", "headphone_out");
    const hi = portIndex(load, "inputs", "headphone_load");
    const a = portSpecs(source, "outputs", "headphone_out");
    const h = portSpecs(load, "inputs", "headphone_load");
    push("source", "Max output voltage", a.maxVrms, `outputs.${ai}.maxVrms`, (v: number) => `${v} Vrms`);
    push("source", "Max output current", a.maxCurrentMa, `outputs.${ai}.maxCurrentMa`, (v: number) => `${v} mA`);
    push("source", "Output impedance", a.outputImpedanceOhm, `outputs.${ai}.outputImpedanceOhm`, (v: number) => `${v} Ω`);
    push("load", "Impedance", h.nominalImpedanceOhm, `inputs.${hi}.nominalImpedanceOhm`, (v: number) => `${v} Ω`);
    push("load", "Sensitivity", h.sensitivity, `inputs.${hi}.sensitivity`, (v: { value: number; unit?: string }) => `${v.value} ${v.unit ?? "dB/mW"}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// The committed list (web/data/pairings.json)
// ---------------------------------------------------------------------------

export interface PairingEntry {
  slug: string;
  kind: PairKind;
  sourceId: string;
  loadId: string;
  /** Verdict when the list was generated (the page recomputes it live). */
  verdict: PairVerdict;
  /** field_meta confidence per used-spec key, per side, from the catalog. */
  trust: { source: Record<string, Trust>; load: Record<string, Trust> };
  /**
   * Candidate alternatives, best first. For warn/fail: amps that pass with
   * this load; for pass: other loads this amp drives. The page re-evaluates
   * them and shows the first three that still pass.
   */
  alternatives: string[];
}

export interface PairingsFile {
  generatedAt: string;
  catalogCommit: string;
  context: ListeningContext;
  pairs: PairingEntry[];
  /** Spec snapshot of every component referenced, as reviewed. Used by the
   *  tests and as a fallback when Supabase isn't configured (local dev). */
  components: Record<string, PairComponent>;
}

/** Alternatives that really pass, in order, at most `max`. */
export function passingAlternatives(
  entry: Pick<PairingEntry, "verdict" | "alternatives">,
  source: PairComponent,
  load: PairComponent,
  lookup: (id: string) => PairComponent | undefined,
  max = 3,
): PairComponent[] {
  const out: PairComponent[] = [];
  for (const id of entry.alternatives) {
    if (out.length >= max) break;
    const alt = lookup(id);
    if (!alt) continue;
    const ev = entry.verdict === "pass" ? evaluatePair(source, alt) : evaluatePair(alt, load);
    if (ev?.complete && ev.verdict === "pass") out.push(alt);
  }
  return out;
}
