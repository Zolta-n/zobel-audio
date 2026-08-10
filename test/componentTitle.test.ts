import { test } from "node:test";
import assert from "node:assert/strict";
import { fullComponentName } from "../web/lib/componentTitle";

test("prefixes the brand when the name does not carry it", () => {
  assert.equal(fullComponentName("Arcam", "SA30"), "Arcam SA30");
  assert.equal(fullComponentName("KEF", "LS50 Meta"), "KEF LS50 Meta");
});

test("does not repeat a brand the name already starts with", () => {
  // ~92 of 166 catalogue rows are stored this way.
  assert.equal(fullComponentName("Wharfedale", "Wharfedale LINTON"), "Wharfedale LINTON");
  assert.equal(fullComponentName("JDS Labs", "JDS Labs Atom Amp+"), "JDS Labs Atom Amp+");
});

test("ignores case when comparing", () => {
  assert.equal(fullComponentName("ARCAM", "Arcam SA30"), "Arcam SA30");
  assert.equal(fullComponentName("audeze", "Audeze LCD-X"), "Audeze LCD-X");
});

test("ignores spacing and punctuation differences in the brand", () => {
  // Stored manufacturer and the name's wording disagree on spacing.
  assert.equal(fullComponentName("Fezzaudio", "Fezz Audio Omega"), "Fezz Audio Omega");
  assert.equal(fullComponentName("Bowers & Wilkins", "Bowers and Wilkins 606"), "Bowers and Wilkins 606");
});

test("does not treat a brand as a prefix of a merely similar word", () => {
  assert.equal(fullComponentName("Meze", "Mezzo Forte"), "Meze Mezzo Forte");
});

test("handles a missing or blank manufacturer", () => {
  assert.equal(fullComponentName(null, "SA30"), "SA30");
  assert.equal(fullComponentName(undefined, "SA30"), "SA30");
  assert.equal(fullComponentName("   ", "SA30"), "SA30");
});
