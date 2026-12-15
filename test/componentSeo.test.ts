import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildDescription,
  fallbackDescription,
  plainLanguageLines,
  productJsonLd,
  jsonLdString,
  MAX_DESCRIPTION,
} from "../web/lib/componentSeo";
import { brandSlug, summarizeBrands } from "../web/lib/brands";
import type { UIComponent } from "../web/types";

const speaker: UIComponent = {
  id: "kef-ls50-meta",
  name: "LS50 Meta",
  manufacturer: "KEF",
  category: "speaker",
  inputs: [{
    domain: "speaker", connector: "speaker_binding", balanced: false,
    specs: { kind: "speaker_load", nominalImpedanceOhm: 8, minImpedanceOhm: 3.5, sensitivityDb_2_83V_1m: 85, powerHandlingW: null },
  }],
  outputs: [],
};

const amp: UIComponent = {
  id: "amp", name: "Amp 9000 With A Rather Long Model Name Indeed", manufacturer: "Examplecorp Audio Laboratories",
  category: "integrated",
  inputs: [],
  outputs: [{
    domain: "speaker", connector: "speaker_binding", balanced: false,
    specs: { kind: "speaker_out", powerW: [{ ohm: 4, watts: 160 }, { ohm: 8, watts: 100 }], ratedMinImpedanceOhm: 2, outputImpedanceOhm: 0.05, gainDb: 29 },
  }],
};

const bare: UIComponent = { id: "x", name: "Mystery", manufacturer: "Acme", category: "dac", inputs: [], outputs: [] };

test("description is built from the speaker's own specs", () => {
  assert.equal(
    buildDescription(speaker),
    "KEF LS50 Meta speaker: 8 Ω nominal (3.5 Ω min), 85 dB sensitivity. Check which amplifiers drive it well.",
  );
});

test("missing fields are left out, never invented", () => {
  const d = buildDescription(speaker);
  assert.doesNotMatch(d, /power handling|null|undefined|NaN/);
});

test("long descriptions are trimmed to 160 characters by dropping clauses", () => {
  const d = buildDescription(amp);
  assert.ok(d.length <= MAX_DESCRIPTION, `${d.length}: ${d}`);
  assert.match(d, /160 W into 4 Ω|100 W into 8 Ω/);
});

test("no specs → the generic fallback", () => {
  assert.equal(buildDescription(bare), fallbackDescription(bare));
});

test("plain-language lines follow the engine's data", () => {
  assert.deepEqual(plainLanguageLines(speaker), ["Needs an amplifier that is stable into 3.5 Ω."]);
  assert.deepEqual(plainLanguageLines(amp), ["Rated to drive speakers that dip as low as 2 Ω."]);
  assert.deepEqual(plainLanguageLines(bare), []);
});

test("JSON-LD Product has specs with units and no offers/price", () => {
  const ld = productJsonLd(speaker, "https://zobel.audio/components/kef-ls50-meta", "d");
  assert.equal(ld["@type"], "Product");
  assert.deepEqual(ld.brand, { "@type": "Brand", name: "KEF" });
  assert.equal(ld.offers, undefined);
  assert.equal(ld.aggregateRating, undefined);
  const props = ld.additionalProperty as { name: string; value: number; unitText: string }[];
  assert.deepEqual(props.find((p) => p.name === "Minimum impedance"), {
    "@type": "PropertyValue", name: "Minimum impedance", value: 3.5, unitText: "Ω",
  });
  assert.equal(props.some((p) => p.name === "Power handling"), false);
});

test("jsonLdString cannot close the script tag", () => {
  assert.doesNotMatch(jsonLdString({ name: "</script><script>alert(1)</script>" }), /<\/script>/);
});

test("brand slugs and summaries", () => {
  assert.equal(brandSlug("Bowers & Wilkins"), "bowers-and-wilkins");
  assert.equal(brandSlug("Naim Audio"), "naim-audio");
  assert.equal(brandSlug("Mürzbach"), "murzbach");
  assert.deepEqual(
    summarizeBrands([{ manufacturer: "KEF" }, { manufacturer: "Rega" }, { manufacturer: "KEF" }, { manufacturer: null }]),
    [{ slug: "kef", name: "KEF", count: 2 }, { slug: "rega", name: "Rega", count: 1 }],
  );
});

test("acronym category labels keep their case", () => {
  const dac: UIComponent = {
    id: "d", name: "D90", manufacturer: "Topping", category: "dac", inputs: [],
    outputs: [{ domain: "line", connector: "xlr", balanced: true, specs: { kind: "line_out", outputImpedanceOhm: 100, maxOutputVrms: 4 } }],
  };
  assert.match(buildDescription(dac), /^Topping D90 DAC: 4 Vrms output/);
  assert.match(fallbackDescription({ ...dac, outputs: [] }), /Topping D90 DAC\./);
});
