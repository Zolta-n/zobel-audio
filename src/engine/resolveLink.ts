import type { Cable, Component, Port, SignalDomain } from "../types";

// Priority for picking the link domain when more than one matches and the
// selected cable doesn't settle it.
export const DOMAIN_PRIORITY: SignalDomain[] = ["speaker", "headphone", "line", "phono", "digital"];

export interface ResolvedLink {
  domain: SignalDomain;
  out: Port;
  in: Port;
  /** The chosen out/in ports don't share a physical connector. */
  connectorMismatch: boolean;
  /**
   * The selected cable can't carry any connection these two components share
   * (e.g. an optical cable where only analog ports exist), so the link fell
   * back to DOMAIN_PRIORITY and the cable is not what was evaluated.
   */
  cableMismatch: boolean;
}

/** Signal domains a cable of this kind can physically carry. */
function cableDomains(cable: Cable): SignalDomain[] {
  switch (cable.kind) {
    case "digital":
      return ["digital"];
    case "speaker":
      return ["speaker"];
    case "interconnect":
      return ["headphone", "line", "phono"];
  }
}

/** How well a port pair suits the selected cable (higher is better). */
function pairFit(out: Port, inp: Port, cable: Cable | undefined): number {
  let fit = out.connector === inp.connector ? 4 : 0;
  if (cable?.kind === "digital") {
    // An optical cable should land on the optical ports, not coax.
    if (out.connector === cable.connector) fit += 2;
    if (inp.connector === cable.connector) fit += 2;
  } else if (cable?.kind === "interconnect") {
    // An XLR cable should land on the balanced ports, RCA on the unbalanced.
    if (out.balanced === cable.balanced) fit += 1;
    if (inp.balanced === cable.balanced) fit += 1;
  }
  return fit;
}

function resolveInDomain(
  from: Component,
  to: Component,
  domain: SignalDomain,
  cable: Cable | undefined,
): { out: Port; in: Port } | undefined {
  let best: { out: Port; in: Port; fit: number } | undefined;
  for (const out of (from.outputs ?? []).filter((p) => p.domain === domain)) {
    for (const inp of (to.inputs ?? []).filter((p) => p.domain === domain)) {
      const fit = pairFit(out, inp, cable);
      // Strictly-greater keeps the first-declared pair on ties.
      if (!best || fit > best.fit) best = { out, in: inp, fit };
    }
  }
  return best;
}

/**
 * Pick the single out→in port pair a link is evaluated over.
 *
 * The selected cable decides the domain when the two components offer more
 * than one (a streamer with analog + optical outs feeding an amp with a
 * built-in DAC): a digital cable evaluates the digital path, an interconnect
 * the analog one. With no cable, or a cable neither side can use, the first
 * shared domain in DOMAIN_PRIORITY wins.
 */
export function resolveLink(from: Component, to: Component, cable?: Cable): ResolvedLink | undefined {
  const preferred = cable ? cableDomains(cable) : undefined;
  const passes: { domains: SignalDomain[]; cableMismatch: boolean }[] = preferred
    ? [
        { domains: DOMAIN_PRIORITY.filter((d) => preferred.includes(d)), cableMismatch: false },
        { domains: DOMAIN_PRIORITY.filter((d) => !preferred.includes(d)), cableMismatch: true },
      ]
    : [{ domains: DOMAIN_PRIORITY, cableMismatch: false }];

  for (const pass of passes) {
    for (const domain of pass.domains) {
      const pair = resolveInDomain(from, to, domain, pass.cableMismatch ? undefined : cable);
      if (!pair) continue;
      return {
        domain,
        out: pair.out,
        in: pair.in,
        connectorMismatch: pair.out.connector !== pair.in.connector,
        cableMismatch: pass.cableMismatch,
      };
    }
  }
  return undefined;
}
