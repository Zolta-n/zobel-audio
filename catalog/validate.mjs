#!/usr/bin/env node
// Validates catalog/specs/**/*.json against the engine's port schema (src/types.ts)
// plus plausibility ranges. No dependencies:  node catalog/validate.mjs [file|dir ...]
// Exit code 1 if any ERROR. WARN lines are for the checker to look at, not blockers.
import fs from "node:fs";
import path from "node:path";

const CATEGORIES = ["source", "turntable", "dac", "preamp", "power_amp", "tube_amp_se", "tube_amp_pp",
  "integrated", "headphone_amp", "speaker", "headphone"];
const DOMAINS = ["digital", "line", "phono", "speaker", "headphone"];
const CONNECTORS = ["usb", "coax", "optical", "aes", "i2s", "rca", "xlr", "trs", "xlr4", "speaker_binding"];
const CONFIDENCE = ["model_knowledge", "estimated_typical", "typical_for_chipset", "estimated_from_graph",
  "derived", "inferred", "rated", "measured"];

// kind -> { dir, domain, required fields, numeric ranges [min,max] (ERROR outside hard, WARN outside soft) }
const KINDS = {
  line_out: { dir: "outputs", domain: ["line"], req: ["outputImpedanceOhm", "maxOutputVrms"],
    range: { outputImpedanceOhm: [0, 10000, 0, 2500], maxOutputVrms: [0.1, 30, 0.5, 12], gainDb: [-20, 40, -10, 30] } },
  speaker_out: { dir: "outputs", domain: ["speaker"], req: ["powerW", "ratedMinImpedanceOhm", "outputImpedanceOhm", "gainDb"],
    range: { ratedMinImpedanceOhm: [0.5, 16, 1, 8], outputImpedanceOhm: [0, 20, 0, 4], gainDb: [10, 50, 20, 42], inputSensitivityVrms: [0.05, 5, 0.1, 2.5] } },
  headphone_out: { dir: "outputs", domain: ["headphone"], req: ["outputImpedanceOhm", "maxVrms", "maxCurrentMa"],
    range: { outputImpedanceOhm: [0, 500, 0, 120], maxVrms: [0.1, 60, 0.5, 30], maxCurrentMa: [1, 5000, 10, 2500], gainDb: [-20, 40, -10, 30] } },
  digital_out: { dir: "outputs", domain: ["digital"], req: ["formats", "maxSampleRateKhz", "maxBitDepth"],
    range: { maxSampleRateKhz: [44.1, 1536, 44.1, 768], maxBitDepth: [16, 32, 16, 32], dsdMaxRateMhz: [2.8, 45.2, 2.8, 22.6] } },
  phono_out: { dir: "outputs", domain: ["phono"], req: ["cartridgeType", "outputVoltageMv"],
    range: { outputVoltageMv: [0.05, 15, 0.1, 10], internalImpedanceOhm: [0.5, 5000, 1, 2000],
             recommendedLoadImpedanceOhm: [1, 100000, 10, 47000], recommendedLoadCapacitancePf: [0, 1000, 50, 400] } },
  line_in: { dir: "inputs", domain: ["line"], req: ["inputImpedanceOhm", "inputSensitivityVrms"],
    range: { inputImpedanceOhm: [500, 2000000, 5000, 200000], inputSensitivityVrms: [0.02, 10, 0.1, 4], maxInputVrms: [0.2, 50, 1, 20] } },
  digital_in: { dir: "inputs", domain: ["digital"], req: ["formats", "maxSampleRateKhz", "maxBitDepth"],
    range: { maxSampleRateKhz: [32, 1536, 44.1, 768], maxBitDepth: [16, 32, 16, 32], dsdMaxRateMhz: [2.8, 45.2, 2.8, 22.6] } },
  phono_in: { dir: "inputs", domain: ["phono"], req: ["cartridgeType", "inputImpedanceOhm", "gainDb"],
    range: { inputImpedanceOhm: [1, 100000, 10, 47000], inputCapacitancePf: [0, 1000, 0, 470], gainDb: [20, 80, 30, 70] } },
  headphone_load: { dir: "inputs", domain: ["headphone"], req: ["nominalImpedanceOhm", "sensitivity"],
    range: { nominalImpedanceOhm: [4, 1000, 8, 600] } },
  speaker_load: { dir: "inputs", domain: ["speaker"], req: ["nominalImpedanceOhm", "minImpedanceOhm", "sensitivityDb_2_83V_1m", "powerHandlingW"],
    range: { nominalImpedanceOhm: [1, 32, 4, 16], minImpedanceOhm: [0.5, 32, 2, 16], sensitivityDb_2_83V_1m: [70, 115, 80, 104], powerHandlingW: [5, 3000, 20, 1000] } },
};
const DAC_RANGE = { dynamicRangeDb: [70, 140, 90, 135], thdPlusNPct: [0, 5, 0, 0.5], intrinsicJitterPs: [0, 10000, 0, 1000], clockAccuracyPpm: [0, 1000, 0, 100] };

let errors = 0, warns = 0;
function files(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) return fs.readdirSync(p).flatMap((f) => files(path.join(p, f)));
  return p.endsWith(".json") ? [p] : [];
}
function check(file) {
  const out = [];
  const E = (m) => { out.push(`ERROR ${m}`); errors++; };
  const W = (m) => { out.push(`WARN  ${m}`); warns++; };
  let c;
  try { c = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { E(`invalid JSON: ${e.message}`); return out; }
  for (const k of ["id", "name", "category", "manufacturer", "specs", "field_meta", "missing_fields", "sources"])
    if (!(k in c)) E(`missing top-level key '${k}'`);
  if (c.id && path.basename(file, ".json") !== c.id) E(`file name must equal id (${c.id})`);
  if (!CATEGORIES.includes(c.category)) E(`category '${c.category}' not in engine enum`);
  const specs = c.specs || {};
  const meta = c.field_meta || {};
  const missing = new Set((c.missing_fields || []).map((m) => `${m.portType}.${m.index}.${m.field}`));
  if (!Array.isArray(c.sources) || c.sources.length === 0) E("sources[] is empty – every record needs at least one URL");

  for (const dir of ["inputs", "outputs"]) {
    (specs[dir] || []).forEach((port, i) => {
      const at = `${dir}.${i}`;
      if (!DOMAINS.includes(port.domain)) E(`${at}.domain '${port.domain}' invalid`);
      if (!CONNECTORS.includes(port.connector)) E(`${at}.connector '${port.connector}' invalid`);
      if (typeof port.balanced !== "boolean") E(`${at}.balanced must be boolean`);
      const s = port.specs || {};
      const K = KINDS[s.kind];
      if (!K) { E(`${at}.specs.kind '${s.kind}' unknown`); return; }
      if (K.dir !== dir) E(`${at}: kind ${s.kind} belongs in ${K.dir}`);
      if (!K.domain.includes(port.domain)) E(`${at}: kind ${s.kind} needs domain ${K.domain}`);
      for (const f of K.req) {
        const v = s[f];
        const empty = v === null || v === undefined || (Array.isArray(v) && v.length === 0);
        if (empty && !missing.has(`${at}.${f}`)) E(`${at}.${f} is empty but not listed in missing_fields`);
        if (!empty && missing.has(`${at}.${f}`)) W(`${at}.${f} has a value but is also in missing_fields`);
      }
      for (const [f, v] of Object.entries(s)) {
        if (f === "kind") continue;
        const key = `${at}.${f}`;
        if (v === null || v === undefined) continue;
        const m = meta[key];
        if (!m) E(`${key} has a value but no field_meta entry`);
        else {
          if (!CONFIDENCE.includes(m.confidence)) E(`${key}: confidence '${m.confidence}' invalid`);
          if (!m.source) E(`${key}: field_meta.source missing (URL, or basis for derived values)`);
          if (m.confidence === "model_knowledge") W(`${key}: model_knowledge – needs a real source before approval`);
        }
        const r = K.range[f];
        if (r && typeof v === "number") {
          if (v < r[0] || v > r[1]) E(`${key}=${v} outside hard range [${r[0]}, ${r[1]}]`);
          else if (v < r[2] || v > r[3]) W(`${key}=${v} unusual (typical ${r[2]}–${r[3]})`);
        }
      }
      if (s.kind === "speaker_out" && Array.isArray(s.powerW)) {
        for (const p of s.powerW) if (!(p.ohm > 0 && p.watts > 0)) E(`${at}.powerW entry invalid: ${JSON.stringify(p)}`);
        const p8 = s.powerW.find((p) => p.ohm === 8), p4 = s.powerW.find((p) => p.ohm === 4);
        if (p8 && p4 && p4.watts < p8.watts * 0.6) W(`${at}: 4 Ω power much lower than 8 Ω – check (tube amps excepted)`);
        if (p8 && (p8.watts > 2000 || p8.watts < 0.5)) E(`${at}: 8 Ω power ${p8.watts} W implausible`);
      }
      if (s.kind === "speaker_load" && s.minImpedanceOhm && s.nominalImpedanceOhm && s.minImpedanceOhm > s.nominalImpedanceOhm * 1.05)
        E(`${at}: minImpedanceOhm (${s.minImpedanceOhm}) above nominal (${s.nominalImpedanceOhm})`);
      if (s.kind === "headphone_load" && s.sensitivity) {
        const { value, unit } = s.sensitivity;
        if (!["dB/mW", "dB/V"].includes(unit)) E(`${at}.sensitivity.unit must be dB/mW or dB/V`);
        const [lo, hi] = unit === "dB/V" ? [80, 140] : [75, 130];
        if (!(value >= lo && value <= hi)) E(`${at}.sensitivity ${value} ${unit} implausible – unit mix-up?`);
      }
      if (s.kind === "phono_out" && s.cartridgeType === "mm" && s.outputVoltageMv < 1) W(`${at}: MM cartridge below 1 mV – is it MC?`);
      if (s.kind === "phono_out" && s.cartridgeType === "mc" && s.outputVoltageMv > 3) W(`${at}: MC cartridge above 3 mV – high-output MC?`);
    });
  }
  if (specs.dac) for (const [f, v] of Object.entries(specs.dac)) {
    const r = DAC_RANGE[f];
    if (r && typeof v === "number" && (v < r[0] || v > r[1])) E(`dac.${f}=${v} outside range`);
    if (v !== null && v !== undefined && f !== "chipset" && !meta[`dac.${f}`]) E(`dac.${f} has a value but no field_meta entry`);
  }
  const ins = specs.inputs || [], outs = specs.outputs || [];
  const need = {
    speaker: () => ins.some((p) => p.specs?.kind === "speaker_load"),
    headphone: () => ins.some((p) => p.specs?.kind === "headphone_load"),
    power_amp: () => outs.some((p) => p.specs?.kind === "speaker_out"),
    integrated: () => outs.some((p) => p.specs?.kind === "speaker_out"),
    tube_amp_se: () => outs.some((p) => p.specs?.kind === "speaker_out"),
    tube_amp_pp: () => outs.some((p) => p.specs?.kind === "speaker_out"),
    turntable: () => outs.some((p) => p.specs?.kind === "phono_out" || p.specs?.kind === "line_out"),
    headphone_amp: () => outs.some((p) => p.specs?.kind === "headphone_out"),
    dac: () => outs.some((p) => ["line_out", "headphone_out"].includes(p.specs?.kind)),
  };
  if (need[c.category] && !need[c.category]()) E(`category ${c.category} lacks its defining port`);
  return out;
}

const args = process.argv.slice(2);
const targets = (args.length ? args : [path.join(path.dirname(new URL(import.meta.url).pathname), "specs")]).flatMap(files);
for (const f of targets) {
  const res = check(f);
  if (res.length) console.log(`${path.relative(process.cwd(), f)}\n  ${res.join("\n  ")}`);
}
console.log(`\n${targets.length} file(s): ${errors} error(s), ${warns} warning(s)`);
process.exit(errors ? 1 : 0);
