import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  answerSentence,
  evaluatePair,
  pairingSlug,
  parsePairingSlug,
  pairKind,
  passingAlternatives,
  usedSpecs,
  type PairComponent,
  type PairingsFile,
} from "../web/lib/pairings";

const file = JSON.parse(readFileSync(new URL("../web/data/pairings.json", import.meta.url), "utf8")) as PairingsFile;
const comp = (id: string) => file.components[id];

const amp: PairComponent = {
  id: "amp", name: "Amp", category: "integrated", manufacturer: "A", inputs: [],
  outputs: [{ domain: "speaker", connector: "speaker_binding", balanced: false,
    specs: { kind: "speaker_out", powerW: [{ ohm: 8, watts: 400 }, { ohm: 4, watts: 700 }], ratedMinImpedanceOhm: 4, outputImpedanceOhm: 0.05, gainDb: 29 } }],
};
const speaker = (over: Record<string, unknown> = {}): PairComponent => ({
  id: "spk", name: "Speaker", category: "speaker", manufacturer: "S", outputs: [],
  inputs: [{ domain: "speaker", connector: "speaker_binding", balanced: false,
    specs: { kind: "speaker_load", nominalImpedanceOhm: 8, minImpedanceOhm: 5, sensitivityDb_2_83V_1m: 90, powerHandlingW: 300, ...over } }],
});

// ---- slugs ------------------------------------------------------------------

test("slug format is <source-id>--<load-id> and round-trips", () => {
  assert.equal(pairingSlug("nad-c-316bee-v2", "kef-ls50-meta"), "nad-c-316bee-v2--kef-ls50-meta");
  assert.deepEqual(parsePairingSlug("nad-c-316bee-v2--kef-ls50-meta"), { sourceId: "nad-c-316bee-v2", loadId: "kef-ls50-meta" });
  for (const bad of ["a", "a--", "--b", "a--b--c", "A--b", "a b--c"]) assert.equal(parsePairingSlug(bad), null, bad);
});

test("committed list: slugs match ids, source → load only, no reverse duplicates", () => {
  const slugs = new Set<string>();
  for (const p of file.pairs) {
    assert.equal(p.slug, pairingSlug(p.sourceId, p.loadId));
    assert.ok(!slugs.has(p.slug), `duplicate ${p.slug}`);
    assert.ok(!slugs.has(pairingSlug(p.loadId, p.sourceId)), `reverse duplicate ${p.slug}`);
    slugs.add(p.slug);
  }
  assert.ok(file.pairs.length >= 40);
});

// ---- completeness -------------------------------------------------------------

test("a complete pair evaluates complete; removing a spec the checks need excludes it", () => {
  const full = evaluatePair(amp, speaker());
  assert.ok(full?.complete);
  const noMin = evaluatePair(amp, speaker({ minImpedanceOhm: undefined }));
  assert.equal(noMin?.complete, false);
  assert.deepEqual(noMin?.incompleteChecks, ["impedance_stability"]);
  const noSens = evaluatePair(amp, speaker({ sensitivityDb_2_83V_1m: undefined }));
  assert.equal(noSens?.complete, false);
});

test("active speakers and mismatched categories are not pairs", () => {
  const active: PairComponent = { ...speaker(), inputs: [{ domain: "line", connector: "rca", balanced: false, specs: { kind: "line_in", inputImpedanceOhm: 10000, inputSensitivityVrms: 1 } }] };
  assert.equal(pairKind(amp, active), null);
  assert.equal(pairKind(speaker(), amp), null);
});

test("every committed pair is complete and its stored verdict matches the engine", () => {
  for (const p of file.pairs) {
    const ev = evaluatePair(comp(p.sourceId)!, comp(p.loadId)!);
    assert.ok(ev?.complete, `${p.slug} incomplete`);
    assert.equal(ev.kind, p.kind, p.slug);
    assert.equal(ev.verdict, p.verdict, p.slug);
  }
});

// ---- the one-sentence answer ---------------------------------------------------

test("answer: pass reports headroom at the stated assumptions", () => {
  const ev = evaluatePair(amp, speaker())!;
  assert.equal(ev.verdict, "pass");
  assert.match(answerSentence(ev, amp, speaker()), /^Yes, .*dB of headroom at 85 dB average from 3 m\.$/);
});

test("answer: fail on impedance names both numbers", () => {
  const s = speaker({ minImpedanceOhm: 3 });
  const ev = evaluatePair(amp, s)!;
  assert.equal(ev.verdict, "fail");
  assert.equal(answerSentence(ev, amp, s), "Not safely: the speaker dips to 3 Ω, but the amp is only rated down to 4 Ω.");
});

test("answer: fail on power gives needed vs available watts", () => {
  const s = speaker({ sensitivityDb_2_83V_1m: 78 });
  const ev = evaluatePair(amp, s)!;
  assert.equal(ev.verdict, "fail");
  assert.match(answerSentence(ev, amp, s), /^No: it needs about \d+ W for 100 dB peaks at 3 m, but the amp gives about 400 W into 8 Ω\.$/);
});

test("answer: warn names the reason in plain words", () => {
  const s = speaker({ sensitivityDb_2_83V_1m: 85 });
  const ev = evaluatePair(amp, s)!;
  assert.equal(ev.verdict, "warn");
  assert.match(answerSentence(ev, amp, s), /^Only just: about [\d.]+ dB of headroom .* marginal for dynamic peaks\.$/);
});

test("answer: every committed pair gets a sentence that fits its verdict", () => {
  const start = { pass: /^Yes/, warn: /^(Only just|It drives|Probably|Mostly|Yes, with a caveat|Yes electrically)/, fail: /^(No|Not safely|It has the power)/ };
  for (const p of file.pairs) {
    const s = comp(p.sourceId)!, l = comp(p.loadId)!;
    const text = answerSentence(evaluatePair(s, l)!, s, l);
    assert.match(text, start[p.verdict], `${p.slug}: ${text}`);
    assert.doesNotMatch(text, /undefined|NaN|see the details/, `${p.slug}: ${text}`);
  }
});

// ---- alternatives ---------------------------------------------------------------

test("alternatives really pass, and every page has at least one", () => {
  for (const p of file.pairs) {
    const s = comp(p.sourceId)!, l = comp(p.loadId)!;
    const alts = passingAlternatives(p, s, l, comp);
    assert.ok(alts.length >= 1, `${p.slug} has no passing alternative`);
    assert.ok(alts.length <= 3);
    for (const a of alts) {
      const ev = p.verdict === "pass" ? evaluatePair(s, a) : evaluatePair(a, l);
      assert.ok(ev?.complete && ev.verdict === "pass", `${p.slug}: alternative ${a.id} does not pass`);
      assert.ok(a.id !== s.id && a.id !== l.id);
    }
  }
});

test("passingAlternatives drops a candidate that no longer passes", () => {
  const weakAmp: PairComponent = {
    ...amp, id: "weak",
    outputs: [{ domain: "speaker", connector: "speaker_binding", balanced: false,
      specs: { kind: "speaker_out", powerW: [{ ohm: 8, watts: 2 }], ratedMinImpedanceOhm: 4, outputImpedanceOhm: 0.05, gainDb: 29 } }],
  };
  const got = passingAlternatives({ verdict: "fail", alternatives: ["weak", "amp"] }, weakAmp, speaker(), (id) => (id === "amp" ? amp : id === "weak" ? weakAmp : undefined));
  assert.deepEqual(got.map((c) => c.id), ["amp"]);
});

// ---- used specs and trust ----------------------------------------------------------

test("used specs list only the fields the checks read, with field_meta keys", () => {
  const keys = usedSpecs("speaker", amp, speaker()).map((u) => u.metaKey);
  assert.deepEqual(keys, [
    "outputs.0.powerW", "outputs.0.ratedMinImpedanceOhm", "outputs.0.outputImpedanceOhm",
    "inputs.0.nominalImpedanceOhm", "inputs.0.minImpedanceOhm", "inputs.0.sensitivityDb_2_83V_1m", "inputs.0.powerHandlingW",
  ]);
  for (const p of file.pairs) {
    for (const t of [...Object.values(p.trust.source), ...Object.values(p.trust.load)]) {
      assert.ok(["measured", "rated", "estimated"].includes(t), `${p.slug}: ${t}`);
    }
  }
});
