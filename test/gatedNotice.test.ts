import { test } from "node:test";
import assert from "node:assert/strict";
import { gatedRouteNotice, mailtoHref } from "../web/lib/gatedNotice";

test("known ?upgrade= values get a free-launch notice without plan or price wording", () => {
  for (const param of ["add", "recollect"]) {
    const n = gatedRouteNotice(param);
    assert.ok(n, param);
    assert.match(n.message, /isn’t open to the public yet/);
    assert.doesNotMatch(`${n.message} ${n.linkLabel}`, /paid|plan|upgrade|price/i);
  }
});

test("absent or unknown params render nothing (no injected copy)", () => {
  assert.equal(gatedRouteNotice(undefined), null);
  assert.equal(gatedRouteNotice(null), null);
  assert.equal(gatedRouteNotice(""), null);
  assert.equal(gatedRouteNotice("<script>"), null);
});

test("recollect subject names the component when given", () => {
  assert.equal(gatedRouteNotice("recollect", "Topping D90")?.mailSubject, "Spec correction: Topping D90");
  assert.equal(gatedRouteNotice("recollect")?.mailSubject, "Spec correction");
});

test("mailtoHref encodes subject and body", () => {
  assert.equal(
    mailtoHref("a@b.c", "A & B", "x\ny"),
    "mailto:a@b.c?subject=A%20%26%20B&body=x%0Ay",
  );
});
