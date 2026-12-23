import type {
  Chain,
  Component,
  Port,
  SignalDomain,
  Cable,
  InterconnectCable,
  SpeakerCable,
  DigitalCable,
  LineOut,
  LineIn,
  SpeakerOut,
  SpeakerLoad,
  HeadphoneOut,
  HeadphoneLoad,
  DigitalOut,
  DigitalIn,
  PhonoOut,
  PhonoIn,
} from "../types";
import type { CheckResult, Verdict } from "./checkResult";
import { overallVerdict } from "./checkResult";
import { impedanceBridging, hfRolloff, gainStaging } from "./checks/lineLink";
import {
  speakerPowerHeadroom,
  speakerImpedanceStability,
  dampingFactor,
  powerHandling,
} from "./checks/speakerLink";
import { headphoneDrive, headphoneOutputImpedance } from "./checks/headphoneLink";
import {
  phonoCartridgeMatch,
  phonoImpedanceLoading,
  phonoCapacitanceLoading,
  phonoGainAdequacy,
} from "./checks/phonoLink";
import { digitalLink, digitalInterfaceNotes } from "./checks/digitalLink";
import { recommendForChain } from "./recommend";
import type { Recommendation } from "./recommend";
import { gainStructure, endToEndSpl } from "./system";
import { resolveLink } from "./resolveLink";

export interface LinkReport {
  from: string;
  to: string;
  domain: SignalDomain;
  results: CheckResult[];
  verdict: Verdict;
}

export interface SystemReport {
  links: LinkReport[];
  system: CheckResult[];
  /** Advisory rankings (D/A placement, connection choice). Never affect verdicts. */
  recommendations: Recommendation[];
  overall: Verdict;
}

export type {
  Recommendation,
  RecommendationOption,
  RecommendationKind,
  RecommendationConfidence,
  LinkOption,
} from "./recommend";
export { enumerateLinkOptions } from "./recommend";

// Which spec kinds each domain's checks expect on the out/in ports.
const EXPECTED_KINDS: Record<SignalDomain, { out: string; in: string }> = {
  digital: { out: "digital_out", in: "digital_in" },
  line: { out: "line_out", in: "line_in" },
  phono: { out: "phono_out", in: "phono_in" },
  speaker: { out: "speaker_out", in: "speaker_load" },
  headphone: { out: "headphone_out", in: "headphone_load" },
};

function asInterconnect(cable?: Cable): InterconnectCable | undefined {
  return cable?.kind === "interconnect" ? cable : undefined;
}
function asSpeakerCable(cable?: Cable): SpeakerCable | undefined {
  return cable?.kind === "speaker" ? cable : undefined;
}
function asDigitalCable(cable?: Cable): DigitalCable | undefined {
  return cable?.kind === "digital" ? cable : undefined;
}

function cableName(cable: Cable): string {
  if (cable.kind === "digital") return `${cable.connector} digital cable`;
  return cable.kind === "speaker" ? "speaker cable" : "analog interconnect";
}

/** Run all checks for a single resolved link. */
function checkLink(
  domain: SignalDomain,
  out: Port,
  inp: Port,
  cable: Cable | undefined,
  chain: Chain,
): CheckResult[] {
  // Guard the casts below: a port whose specs.kind disagrees with its domain is
  // malformed data (bad scrape/manual entry) — report it instead of mis-reading it.
  const expected = EXPECTED_KINDS[domain];
  if (out.specs?.kind !== expected.out || inp.specs?.kind !== expected.in) {
    return [
      {
        id: "spec_kind_mismatch",
        label: "Component data",
        verdict: "fail",
        explanation:
          `Malformed component data on this ${domain} link: expected ${expected.out} → ${expected.in} specs but got ` +
          `${out.specs?.kind ?? "none"} → ${inp.specs?.kind ?? "none"}. Fix the component's port definitions.`,
      },
    ];
  }

  switch (domain) {
    case "digital":
      return [
        digitalLink(out.specs as DigitalOut, inp.specs as DigitalIn, asDigitalCable(cable)),
        ...digitalInterfaceNotes(out, inp, asDigitalCable(cable)),
      ];
    case "line": {
      const o = out.specs as LineOut;
      const i = inp.specs as LineIn;
      return [
        impedanceBridging(o.outputImpedanceOhm, i.inputImpedanceOhm),
        hfRolloff(o.outputImpedanceOhm, asInterconnect(cable)),
        gainStaging(o.maxOutputVrms, i.inputSensitivityVrms, i.maxInputVrms),
      ];
    }
    case "phono": {
      const cart = out.specs as PhonoOut;
      const stage = inp.specs as PhonoIn;
      return [
        phonoCartridgeMatch(cart, stage),
        phonoImpedanceLoading(cart, stage),
        phonoCapacitanceLoading(cart, stage, asInterconnect(cable)),
        phonoGainAdequacy(cart, stage),
      ];
    }
    case "speaker": {
      const amp = out.specs as SpeakerOut;
      const spk = inp.specs as SpeakerLoad;
      return [
        speakerPowerHeadroom(spk, amp, chain.context),
        speakerImpedanceStability(spk, amp),
        dampingFactor(spk, amp, asSpeakerCable(cable)),
        powerHandling(spk, amp),
      ];
    }
    case "headphone": {
      const amp = out.specs as HeadphoneOut;
      const hp = inp.specs as HeadphoneLoad;
      return [
        headphoneDrive(hp, amp, chain.context),
        headphoneOutputImpedance(hp, amp),
      ];
    }
    default: {
      const exhausted: never = domain;
      throw new Error(`Unhandled signal domain: ${exhausted}`);
    }
  }
}

/** Evaluate a full chain: per-link checks plus system-wide checks. */
export function evaluateChain(chain: Chain): SystemReport {
  const links: LinkReport[] = [];

  for (let i = 0; i < chain.nodes.length - 1; i++) {
    const fromNode = chain.nodes[i]!;
    const toNode = chain.nodes[i + 1]!;
    const link = resolveLink(fromNode.component, toNode.component, fromNode.cableToNext);
    if (!link) {
      links.push({
        from: fromNode.component.name,
        to: toNode.component.name,
        domain: "line",
        results: [
          {
            id: "no_link",
            label: "Connection",
            verdict: "fail",
            explanation: `No compatible port domain between ${fromNode.component.name} and ${toNode.component.name}.`,
          },
        ],
        verdict: "fail",
      });
      continue;
    }
    const cable = fromNode.cableToNext;
    // A cable that can't make this connection isn't fed to the checks.
    const results = checkLink(link.domain, link.out, link.in, link.cableMismatch ? undefined : cable, chain);
    if (cable && link.cableMismatch) {
      results.push({
        id: "cable_match",
        label: "Selected cable",
        verdict: "warn",
        explanation:
          `The selected ${cableName(cable)} can't connect ${fromNode.component.name} to ${toNode.component.name} — ` +
          `they share no ${cable.kind === "digital" ? "digital" : cable.kind === "speaker" ? "speaker-level" : "analog"} connection. ` +
          `Evaluated over the ${link.domain} connection instead; pick a matching cable.`,
      });
    } else if (
      cable?.kind === "digital" &&
      (link.out.connector !== cable.connector || link.in.connector !== cable.connector)
    ) {
      results.push({
        id: "cable_match",
        label: "Selected cable",
        verdict: "warn",
        explanation:
          `The selected ${cableName(cable)} doesn't fit both ends: the digital output is ${link.out.connector}, ` +
          `the input is ${link.in.connector}. Pick the cable type both devices share.`,
      });
    }
    if (link.connectorMismatch) {
      results.push({
        id: "connector_match",
        label: "Physical connector",
        verdict: "warn",
        explanation: `No shared ${link.domain} connector: output is ${link.out.connector}, input is ${link.in.connector} — an adapter or different cable is needed.`,
      });
    }
    links.push({
      from: fromNode.component.name,
      to: toNode.component.name,
      domain: link.domain,
      results,
      // Info-neutral roll-up: informational notes (interface topology, missing
      // specs) must not drag a verified link below "pass".
      verdict: overallVerdict(results),
    });
  }

  // Terminal power/drive check feeds the end-to-end SPL roll-up.
  const terminalLink = links[links.length - 1];
  const terminalPowerCheck = terminalLink?.results.find(
    (r) => r.id === "speaker_power_headroom" || r.id === "headphone_drive",
  );

  const system: CheckResult[] = [endToEndSpl(terminalPowerCheck), gainStructure(chain)];

  // Advisory layer: ranks real alternatives (D/A placement, connector choice).
  // Recommendations are not CheckResults and never influence the verdict.
  const recommendations = recommendForChain(chain);

  // Headline verdict: info results are neutral here — a well-matched chain with
  // informational notes still reads as an overall pass (see overallVerdict).
  const overall = overallVerdict([...links.flatMap((l) => l.results), ...system]);
  return { links, system, recommendations, overall };
}

/** Pretty-print a report to a string (used by the demo). */
export function formatReport(report: SystemReport): string {
  const icon: Record<Verdict, string> = { pass: "✅", info: "ℹ️ ", warn: "⚠️ ", fail: "❌" };
  const lines: string[] = [];
  lines.push(`OVERALL: ${icon[report.overall]} ${report.overall.toUpperCase()}\n`);
  for (const link of report.links) {
    lines.push(`${link.from}  →  ${link.to}   [${link.domain}]  ${icon[link.verdict]}`);
    for (const r of link.results) {
      lines.push(`    ${icon[r.verdict]} ${r.label}: ${r.explanation}`);
    }
    lines.push("");
  }
  lines.push("SYSTEM");
  for (const r of report.system) {
    lines.push(`    ${icon[r.verdict]} ${r.label}: ${r.explanation}`);
  }
  if (report.recommendations.length > 0) {
    lines.push("");
    lines.push("RECOMMENDATIONS");
    for (const rec of report.recommendations) {
      lines.push(`    💡 ${rec.title} (${rec.confidence === "spec" ? "spec-based" : "rule of thumb"})`);
      lines.push(`       ${rec.detail}`);
      for (const opt of rec.options) {
        lines.push(`         ${opt === rec.options[0] ? "★" : "·"} ${opt.label} [${opt.score.toFixed(0)}] — ${opt.rationale}`);
      }
    }
  }
  return lines.join("\n");
}
