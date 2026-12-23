import { test } from "node:test";
import assert from "node:assert/strict";
import { moveChainEntry } from "../web/lib/chainReorder";
import type { ChainEntry, UIComponent } from "../web/types";

const comp = (id: string, category: UIComponent["category"]): UIComponent => ({ id, name: id, category, inputs: [], outputs: [] });
const chain = (): ChainEntry[] => [
  { component: comp("src", "source"), cableId: "usb" },
  { component: comp("dac", "dac"), cableId: "rca-3m" },
  { component: comp("pre", "preamp"), cableId: "xlr-3m" },
  { component: comp("amp", "power_amp"), cableId: "speaker-16awg-3m" },
  { component: comp("spk", "speaker"), cableId: "none" },
];
const ids = (c: ChainEntry[]) => c.map((e) => e.component.id);

test("moveChainEntry reorders and leaves the input untouched", () => {
  const before = chain();
  const after = moveChainEntry(before, 0, 2);
  assert.deepEqual(ids(after), ["dac", "pre", "src", "amp", "spk"]);
  assert.deepEqual(ids(before), ["src", "dac", "pre", "amp", "spk"]);
  assert.equal(before[0]!.cableId, "usb");
});

test("surviving links keep their cable; new links get a suggestion; last has none", () => {
  const after = moveChainEntry(chain(), 0, 2);
  assert.equal(after[0]!.cableId, "rca-3m"); // dac → pre survived
  assert.equal(after[3]!.cableId, "speaker-16awg-3m"); // amp → spk survived
  assert.notEqual(after[1]!.cableId, "xlr-3m"); // pre → src is a new link
  const toEnd = moveChainEntry(chain(), 1, 4);
  assert.deepEqual(ids(toEnd), ["src", "pre", "amp", "spk", "dac"]);
  assert.equal(toEnd[4]!.cableId, "none");
  assert.equal(toEnd[1]!.cableId, "xlr-3m"); // pre → amp survived
});

test("no-op and out-of-range moves return the same chain", () => {
  const c = chain();
  assert.equal(moveChainEntry(c, 2, 2), c);
  assert.equal(moveChainEntry(c, 0, 9), c);
  assert.equal(moveChainEntry(c, -1, 2), c);
});
