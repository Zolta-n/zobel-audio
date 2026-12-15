// SEO helpers for component pages: meta description, plain-language summary
// lines and JSON-LD. Pure (relative imports only) so the repo-root test suite
// can exercise them.
//
// Rule for everything here: use only values the record actually holds. A
// missing field drops its clause; nothing is estimated or invented.

import type { UIComponent, Port, ComponentCategory } from "../types";
import { CATEGORY_LABELS_SINGULAR } from "../types";
import { fullComponentName } from "./componentTitle";
import { THRESHOLDS } from "../../src/engine/thresholds";

export const MAX_DESCRIPTION = 160;

type Specs = Record<string, unknown>;

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/** 3.5 → "3.5", 8 → "8", 2.25 → "2.25", 0.1000001 → "0.1" */
const fmt = (n: number): string => String(Number(n.toPrecision(4)));

function portSpecs(ports: Port[], kind: string): Specs | null {
  const p = ports.find((x) => (x.specs as Specs | undefined)?.kind === kind);
  return (p?.specs as Specs | undefined) ?? null;
}

const AMP_CATEGORIES: ComponentCategory[] = [
  "integrated", "power_amp", "tube_amp_se", "tube_amp_pp",
];

/** Spec clauses for the description, most important first. */
function specClauses(c: UIComponent): string[] {
  const out: string[] = [];

  const spk = portSpecs(c.inputs, "speaker_load");
  if (spk) {
    const nom = num(spk.nominalImpedanceOhm);
    const min = num(spk.minImpedanceOhm);
    const sens = num(spk.sensitivityDb_2_83V_1m);
    if (nom) out.push(min && min < nom ? `${fmt(nom)} Ω nominal (${fmt(min)} Ω min)` : `${fmt(nom)} Ω nominal`);
    if (sens) out.push(`${fmt(sens)} dB sensitivity`);
    const handling = num(spk.powerHandlingW);
    if (handling) out.push(`${fmt(handling)} W power handling`);
  }

  const hp = portSpecs(c.inputs, "headphone_load");
  if (hp) {
    const z = num(hp.nominalImpedanceOhm);
    const s = hp.sensitivity as { value?: unknown; unit?: unknown } | undefined;
    if (z) out.push(`${fmt(z)} Ω`);
    if (num(s?.value)) out.push(`${fmt(s!.value as number)} ${s?.unit === "dB/V" ? "dB/V" : "dB/mW"}`);
  }

  const so = portSpecs(c.outputs, "speaker_out");
  if (so) {
    const pw = (Array.isArray(so.powerW) ? so.powerW : []) as { ohm?: unknown; watts?: unknown }[];
    const ratings = pw
      .filter((p) => num(p.ohm) && num(p.watts))
      .sort((a, b) => (b.ohm as number) - (a.ohm as number))
      .slice(0, 2)
      .map((p) => `${fmt(p.watts as number)} W into ${fmt(p.ohm as number)} Ω`);
    if (ratings.length) out.push(ratings.join(", "));
    const minZ = num(so.ratedMinImpedanceOhm);
    if (minZ) out.push(`rated down to ${fmt(minZ)} Ω`);
  }

  const ho = portSpecs(c.outputs, "headphone_out");
  if (ho) {
    const z = typeof ho.outputImpedanceOhm === "number" && ho.outputImpedanceOhm >= 0 ? ho.outputImpedanceOhm : null;
    const v = num(ho.maxVrms);
    if (z != null) out.push(`${fmt(z)} Ω output impedance`);
    if (v) out.push(`${fmt(v)} Vrms max`);
  }

  const lo = portSpecs(c.outputs, "line_out");
  if (lo && !so && !ho) {
    const v = num(lo.maxOutputVrms);
    const z = typeof lo.outputImpedanceOhm === "number" && lo.outputImpedanceOhm >= 0 ? lo.outputImpedanceOhm : null;
    if (v) out.push(`${fmt(v)} Vrms output`);
    if (z != null) out.push(`${fmt(z)} Ω output impedance`);
  }

  const po = portSpecs(c.outputs, "phono_out");
  if (po) {
    const t = typeof po.cartridgeType === "string" ? po.cartridgeType.toUpperCase() : null;
    const mv = num(po.outputVoltageMv);
    if (t) out.push(`${t} cartridge`);
    if (mv) out.push(`${fmt(mv)} mV output`);
  }

  return out;
}

function callToAction(c: UIComponent): string {
  if (c.category === "speaker") return "Check which amplifiers drive it well.";
  if (c.category === "headphone") return "Check which headphone amps drive it well.";
  if (c.category === "headphone_amp") return "Check which headphones it drives well.";
  if (AMP_CATEGORIES.includes(c.category)) return "Check which speakers it drives well.";
  return "Check how it matches the rest of your chain.";
}

/** Category label for use mid-sentence: "Speaker" → "speaker", but "DAC" stays "DAC". */
function proseLabel(c: UIComponent): string {
  const label = CATEGORY_LABELS_SINGULAR[c.category] ?? "Component";
  return label === label.toUpperCase() ? label : label.toLowerCase();
}

/** The generic description used when a record has no usable specs. */
export function fallbackDescription(c: UIComponent): string {
  const fullName = fullComponentName(c.manufacturer, c.name);
  return (
    `Full specifications and compatibility data for the ${fullName} ${proseLabel(c)}. ` +
    `Check impedance matching, gain staging and power headroom against the rest of your signal chain.`
  );
}

/**
 * Meta description built from the component's own key specs, e.g.
 * "KEF LS50 Meta speaker: 8 Ω nominal (3.5 Ω min), 85 dB sensitivity. Check
 * which amplifiers drive it well." Drops trailing clauses (then the call to
 * action) to stay within 160 characters; falls back to the generic text when
 * no spec is known.
 */
export function buildDescription(c: UIComponent): string {
  const head = `${fullComponentName(c.manufacturer, c.name)} ${proseLabel(c)}`;
  const clauses = specClauses(c);
  if (clauses.length === 0) return fallbackDescription(c);

  const cta = callToAction(c);
  for (let n = clauses.length; n >= 1; n--) {
    const body = `${head}: ${clauses.slice(0, n).join(", ")}.`;
    if (body.length + 1 + cta.length <= MAX_DESCRIPTION) return `${body} ${cta}`;
    if (n === 1 && body.length <= MAX_DESCRIPTION) return body;
  }
  return fallbackDescription(c).length <= MAX_DESCRIPTION
    ? fallbackDescription(c)
    : `${head}. ${cta}`.slice(0, MAX_DESCRIPTION);
}

/**
 * Plain-language lines from the engine's own rules, shown near the top of the
 * component page. Each mirrors a check the engine runs, with its threshold
 * from src/engine/thresholds.ts. Empty when the data doesn't support any.
 */
export function plainLanguageLines(c: UIComponent): string[] {
  const lines: string[] = [];

  const spk = portSpecs(c.inputs, "speaker_load");
  const min = num(spk?.minImpedanceOhm);
  if (min) lines.push(`Needs an amplifier that is stable into ${fmt(min)} Ω.`);

  const hp = portSpecs(c.inputs, "headphone_load");
  const hpZ = num(hp?.nominalImpedanceOhm);
  if (hpZ) {
    const maxOut = hpZ / THRESHOLDS.headphoneZRatioPass;
    lines.push(`Best with a headphone output of ${fmt(maxOut)} Ω output impedance or less.`);
  }

  const so = portSpecs(c.outputs, "speaker_out");
  const ratedMin = num(so?.ratedMinImpedanceOhm);
  if (ratedMin) lines.push(`Rated to drive speakers that dip as low as ${fmt(ratedMin)} Ω.`);

  const lo = portSpecs(c.outputs, "line_out");
  const loZ = typeof lo?.outputImpedanceOhm === "number" && lo.outputImpedanceOhm > 0 ? lo.outputImpedanceOhm : null;
  if (loZ && !so) {
    const minIn = loZ * THRESHOLDS.lineBridgingPassRatio;
    lines.push(`Connect it to inputs of ${minIn >= 1000 ? `${fmt(minIn / 1000)} kΩ` : `${fmt(minIn)} Ω`} or more for a clean impedance bridge.`);
  }

  return lines;
}

interface PropertyValue {
  "@type": "PropertyValue";
  name: string;
  value: number | string;
  unitText?: string;
}

function properties(c: UIComponent): PropertyValue[] {
  const out: PropertyValue[] = [];
  const add = (name: string, v: unknown, unitText?: string) => {
    if (typeof v === "number" && Number.isFinite(v)) {
      out.push({ "@type": "PropertyValue", name, value: v, ...(unitText ? { unitText } : {}) });
    }
  };
  const ports = [...c.inputs, ...c.outputs];
  for (const p of ports) {
    const s = (p.specs ?? {}) as Specs;
    switch (s.kind) {
      case "speaker_load":
        add("Nominal impedance", s.nominalImpedanceOhm, "Ω");
        add("Minimum impedance", s.minImpedanceOhm, "Ω");
        add("Sensitivity (2.83 V / 1 m)", s.sensitivityDb_2_83V_1m, "dB");
        add("Power handling", s.powerHandlingW, "W");
        break;
      case "headphone_load": {
        add("Impedance", s.nominalImpedanceOhm, "Ω");
        const sens = s.sensitivity as { value?: unknown; unit?: unknown } | undefined;
        add("Sensitivity", sens?.value, sens?.unit === "dB/V" ? "dB/V" : "dB/mW");
        break;
      }
      case "speaker_out": {
        const pw = (Array.isArray(s.powerW) ? s.powerW : []) as { ohm?: unknown; watts?: unknown }[];
        for (const r of pw) if (num(r.ohm)) add(`Power into ${fmt(r.ohm as number)} Ω`, r.watts, "W");
        add("Rated minimum load", s.ratedMinImpedanceOhm, "Ω");
        add("Output impedance", s.outputImpedanceOhm, "Ω");
        add("Gain", s.gainDb, "dB");
        break;
      }
      case "headphone_out":
        add("Headphone output impedance", s.outputImpedanceOhm, "Ω");
        add("Headphone max output", s.maxVrms, "Vrms");
        add("Headphone max current", s.maxCurrentMa, "mA");
        break;
      case "line_out":
        add("Line output impedance", s.outputImpedanceOhm, "Ω");
        add("Max line output", s.maxOutputVrms, "Vrms");
        break;
      case "line_in":
        add("Line input impedance", s.inputImpedanceOhm, "Ω");
        add("Input sensitivity", s.inputSensitivityVrms, "Vrms");
        break;
      case "phono_out":
        add("Cartridge output", s.outputVoltageMv, "mV");
        break;
      case "phono_in":
        add("Phono input impedance", s.inputImpedanceOhm, "Ω");
        add("Phono gain", s.gainDb, "dB");
        break;
    }
  }
  // A device with several identical ports would repeat each property.
  const seen = new Set<string>();
  return out.filter((p) => {
    const key = `${p.name}|${p.value}|${p.unitText ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * schema.org Product for a component. Deliberately no offers, price or
 * rating: the site shows no prices, and partial offers trigger merchant
 * warnings in Search Console.
 */
export function productJsonLd(c: UIComponent, url: string, description: string): Record<string, unknown> {
  const props = properties(c);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: fullComponentName(c.manufacturer, c.name),
    ...(c.manufacturer ? { brand: { "@type": "Brand", name: c.manufacturer } } : {}),
    category: CATEGORY_LABELS_SINGULAR[c.category] ?? c.category,
    description,
    url,
    ...(c.imageUrl ? { image: c.imageUrl } : {}),
    ...(props.length ? { additionalProperty: props } : {}),
  };
}

/** Serialize JSON-LD for a <script> tag without allowing "</script>" breakout. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
