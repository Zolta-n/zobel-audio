import { test } from "node:test";
import assert from "node:assert/strict";
import { tierForEvent, upgradeReason } from "../web/lib/billing";

test("a completed checkout grants the paid tier", () => {
  assert.equal(tierForEvent("checkout.session.completed"), "paid");
});

test("a deleted subscription revokes access", () => {
  assert.equal(tierForEvent("customer.subscription.deleted"), "free");
});

test("unrecognised events are ignored, not treated as a downgrade", () => {
  // The webhook must not change entitlements on events it does not understand.
  // Returning "free" here would silently revoke access on routine traffic.
  for (const type of [
    "customer.subscription.updated",
    "invoice.paid",
    "charge.succeeded",
    "payment_intent.created",
    "",
    "checkout.session.completed.extra",
  ]) {
    assert.equal(tierForEvent(type), null, type);
  }
});

test("a failed invoice does not revoke access on its own", () => {
  // Stripe retries failed payments over a dunning window; revoking on the first
  // failure would punish a user whose card just needed retrying. Only the
  // subscription's deletion ends access.
  assert.equal(tierForEvent("invoice.payment_failed"), null);
});

test("upgradeReason maps the params the paid-route redirects actually set", () => {
  assert.match(upgradeReason("add") ?? "", /paid plan/i);
  assert.match(upgradeReason("recollect") ?? "", /paid plan/i);
});

test("upgradeReason rejects absent or hand-typed values", () => {
  // Guards against a crafted query string injecting copy into the page.
  for (const v of [null, undefined, "", "nonsense", "<script>"]) {
    assert.equal(upgradeReason(v), null, String(v));
  }
});
