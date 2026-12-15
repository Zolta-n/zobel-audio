#!/usr/bin/env node
/**
 * Select the pairing pages (/pairings/[slug]) from the verified catalog and
 * write them to web/data/pairings.json for review and commit.
 *
 * Usage (from the repo root; needs the root devDependency tsx):
 *   git worktree add ../zobel-catalog origin/catalog/spec-collection --detach
 *   node --import tsx scripts/select-pairings.mjs ../zobel-catalog/catalog [--speaker=35] [--headphone=15]
 *
 * Rules (docs: the pairing-pages handover):
 *   - both components are `checked` in devices.csv (that is what the nightly
 *     sync makes public and verified);
 *   - the pair evaluates as a complete link: every check of that link computes
 *     a value (web/lib/pairings.ts → evaluatePair().complete);
 *   - price tiers equal or one apart;
 *   - popular brands (brand_rank) and well-known models (popularity A/B/C) first;
 *   - a mix of verdicts, including warn and fail;
 *   - no component more than twice per side, no brand pairing twice;
 *   - at least one passing alternative, so every page has unique content.
 * Alternatives are computed here with the same engine; the page re-checks them.
 *
 * The output is deterministic for a given catalog commit.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import {
  evaluatePair,
  answerSentence,
  pairingSlug,
  usedSpecs,
  trustLevel,
  PAIR_CONTEXT,
} from "../web/lib/pairings.ts";

const args = process.argv.slice(2);
const catalogArg = args.find((a) => !a.startsWith("--"));
const opt = (name, def) => {
  const f = args.find((a) => a.startsWith(`--${name}=`));
  return f ? Number(f.split("=")[1]) : def;
};
if (!catalogArg) {
  console.error("usage: node --import tsx scripts/select-pairings.mjs <catalog-dir> [--speaker=35] [--headphone=15]");
  process.exit(2);
}
const TARGET = { speaker: opt("speaker", 35), headphone: opt("headphone", 15) };
// Verdict mix per kind (shares of the target). Filled in this order; any
// shortfall in one verdict is made up from the others.
const MIX = { pass: 0.55, warn: 0.25, fail: 0.2 };

const catalogDir = resolve(catalogArg);
const repoRoot = dirname(catalogDir);
const outFile = resolve(dirname(new URL(import.meta.url).pathname), "../web/data/pairings.json");

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

const TIERS = ["Budget (<$300)", "Mid ($300–1k)", "Upper ($1–3k)", "High-end ($3–10k)", "Above $10k"];
const tierOf = (t) => TIERS.indexOf(t);
const POP = { A: 0, B: 1, C: 2 };

// ---- Load the catalog ------------------------------------------------------

const devices = parseCsv(readFileSync(join(catalogDir, "devices.csv"), "utf8"))
  .filter((d) => d.spec_status === "checked" && d.spec_file);

const items = [];
for (const d of devices) {
  const rec = JSON.parse(readFileSync(join(repoRoot, d.spec_file), "utf8"));
  items.push({
    id: rec.id,
    tier: tierOf(d.price_tier),
    brandRank: Number(d.brand_rank) || 999,
    popularity: POP[d.popularity] ?? 3,
    meta: rec.field_meta ?? {},
    component: {
      id: rec.id,
      name: rec.name,
      category: rec.category,
      manufacturer: rec.manufacturer || d.brand,
      inputs: rec.specs.inputs ?? [],
      outputs: rec.specs.outputs ?? [],
    },
  });
}
const byId = new Map(items.map((i) => [i.id, i]));

// Lower is better: well-known brand and model first.
const fame = (i) => i.brandRank + i.popularity * 8;

// ---- Evaluate every candidate pair -----------------------------------------

const SPEAKER_SRC = new Set(["integrated", "power_amp", "tube_amp_pp", "tube_amp_se"]);
const HP_SRC = new Set(["headphone_amp", "integrated", "dac"]);
const loads = {
  speaker: items.filter((i) => i.component.category === "speaker"),
  headphone: items.filter((i) => i.component.category === "headphone"),
};
const sources = {
  speaker: items.filter((i) => SPEAKER_SRC.has(i.component.category)),
  headphone: items.filter((i) => HP_SRC.has(i.component.category)),
};

const candidates = { speaker: [], headphone: [] };
let evaluated = 0, incomplete = 0, overallDiffers = 0;
for (const kind of ["speaker", "headphone"]) {
  for (const s of sources[kind]) {
    for (const l of loads[kind]) {
      if (s.tier < 0 || l.tier < 0 || Math.abs(s.tier - l.tier) > 1) continue;
      const ev = evaluatePair(s.component, l.component);
      if (!ev || ev.kind !== kind) continue;
      evaluated++;
      if (!ev.complete) { incomplete++; continue; }
      // The builder headlines report.overall; keep pages whose link verdict
      // and overall agree so the page and the builder never disagree.
      const overall = ev.report.overall === "info" ? "pass" : ev.report.overall;
      if (overall !== ev.verdict) { overallDiffers++; continue; }
      candidates[kind].push({ s, l, ev, score: fame(s) + fame(l) + Math.abs(s.tier - l.tier) * 3 });
    }
  }
}
for (const kind of ["speaker", "headphone"]) {
  candidates[kind].sort((a, b) => a.score - b.score || a.s.id.localeCompare(b.s.id) || a.l.id.localeCompare(b.l.id));
}

// ---- Pick a verdict mix with spread ------------------------------------------

function pick(kind) {
  const target = TARGET[kind];
  const want = {
    fail: Math.round(target * MIX.fail),
    warn: Math.round(target * MIX.warn),
  };
  want.pass = target - want.fail - want.warn;
  const uses = new Map();
  const brandPairs = new Set();
  const chosen = [];
  const ok = (c) => {
    const su = uses.get(`s:${c.s.id}`) ?? 0;
    const lu = uses.get(`l:${c.l.id}`) ?? 0;
    const bp = `${c.s.component.manufacturer}|${c.l.component.manufacturer}`;
    return su < 2 && lu < 2 && !brandPairs.has(bp) && alternativesFor(kind, c).length > 0;
  };
  const take = (c) => {
    uses.set(`s:${c.s.id}`, (uses.get(`s:${c.s.id}`) ?? 0) + 1);
    uses.set(`l:${c.l.id}`, (uses.get(`l:${c.l.id}`) ?? 0) + 1);
    brandPairs.add(`${c.s.component.manufacturer}|${c.l.component.manufacturer}`);
    chosen.push(c);
  };
  for (const verdict of ["fail", "warn", "pass"]) {
    for (const c of candidates[kind]) {
      if (chosen.filter((x) => x.ev.verdict === verdict).length >= want[verdict]) break;
      if (c.ev.verdict === verdict && ok(c)) take(c);
    }
  }
  // Shortfall (too few warn/fail candidates): fill with the best remaining.
  for (const c of candidates[kind]) {
    if (chosen.length >= target) break;
    if (!chosen.includes(c) && ok(c)) take(c);
  }
  return chosen;
}

// ---- Alternatives -------------------------------------------------------------

const altCache = new Map();
function alternativesFor(kind, c) {
  const key = `${c.s.id}|${c.l.id}`;
  if (!altCache.has(key)) altCache.set(key, computeAlternatives(kind, c));
  return altCache.get(key);
}

function computeAlternatives(kind, c) {
  const out = [];
  if (c.ev.verdict === "pass") {
    // Other loads this amp drives well.
    for (const l of [...loads[kind]].sort((a, b) => fame(a) - fame(b) || a.id.localeCompare(b.id))) {
      if (l.id === c.l.id || l.tier < 0 || Math.abs(l.tier - c.s.tier) > 1) continue;
      const ev = evaluatePair(c.s.component, l.component);
      if (ev?.complete && ev.verdict === "pass") out.push(l.id);
      if (out.length >= 6) break;
    }
  } else {
    // Amps in a similar price tier that pass with this load.
    for (const s of [...sources[kind]].sort((a, b) => Math.abs(a.tier - c.l.tier) - Math.abs(b.tier - c.l.tier) || fame(a) - fame(b) || a.id.localeCompare(b.id))) {
      if (s.id === c.s.id || s.tier < 0 || Math.abs(s.tier - c.l.tier) > 1) continue;
      const ev = evaluatePair(s.component, c.l.component);
      if (ev?.complete && ev.verdict === "pass") out.push(s.id);
      if (out.length >= 6) break;
    }
  }
  return out;
}

function trustFor(kind, c) {
  const res = { source: {}, load: {} };
  for (const u of usedSpecs(kind, c.s.component, c.l.component)) {
    const item = u.side === "source" ? c.s : c.l;
    const t = trustLevel(item.meta[u.metaKey]?.confidence);
    if (t) res[u.side][u.metaKey] = t;
  }
  return res;
}

// ---- Write ----------------------------------------------------------------------

const pairs = [];
const components = {};
const keep = (id) => { const i = byId.get(id); if (i) components[id] = i.component; };

for (const kind of ["speaker", "headphone"]) {
  for (const c of pick(kind)) {
    const alternatives = alternativesFor(kind, c);
    pairs.push({
      slug: pairingSlug(c.s.id, c.l.id),
      kind,
      sourceId: c.s.id,
      loadId: c.l.id,
      verdict: c.ev.verdict,
      trust: trustFor(kind, c),
      alternatives,
    });
    keep(c.s.id); keep(c.l.id); alternatives.forEach(keep);
  }
}

let catalogCommit = "unknown";
try {
  catalogCommit = execFileSync("git", ["-C", catalogDir, "rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch { /* not a git checkout (e.g. git archive) */ }
if (process.env.CATALOG_COMMIT) catalogCommit = process.env.CATALOG_COMMIT;

const sortedComponents = Object.fromEntries(Object.entries(components).sort(([a], [b]) => a.localeCompare(b)));
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify({
  generatedAt: new Date().toISOString().slice(0, 10),
  catalogCommit,
  context: PAIR_CONTEXT,
  pairs,
  components: sortedComponents,
}, null, 1) + "\n");

// ---- Report for review ----------------------------------------------------------

const name = (id) => { const c = byId.get(id).component; return `${c.manufacturer} ${c.name}`.replace(new RegExp(`^(${c.manufacturer}) \\1 `, "i"), "$1 "); };
console.log(`Evaluated ${evaluated} candidate pairs: ${incomplete} incomplete, ${overallDiffers} where the builder's overall verdict differs.`);
console.log(`Complete candidates: speaker ${candidates.speaker.length}, headphone ${candidates.headphone.length}.\n`);
for (const kind of ["speaker", "headphone"]) {
  const list = pairs.filter((p) => p.kind === kind);
  const count = (v) => list.filter((p) => p.verdict === v).length;
  console.log(`${kind}: ${list.length} (pass ${count("pass")}, warn ${count("warn")}, fail ${count("fail")})`);
  for (const p of list) {
    const s = byId.get(p.sourceId).component, l = byId.get(p.loadId).component;
    console.log(`  ${p.verdict.padEnd(4)}  ${name(p.sourceId)}  →  ${name(p.loadId)}   [${p.alternatives.length} alt]`);
    console.log(`        ${answerSentence(evaluatePair(s, l), s, l)}`);
  }
}
console.log(`\nWrote ${pairs.length} pairs, ${Object.keys(components).length} components → ${outFile}`);
