import "server-only";
import Stripe from "stripe";

/**
 * Billing is off unless Stripe is explicitly configured.
 *
 * The absence of `STRIPE_SECRET_KEY` is the off switch — there is no separate
 * feature flag, so the dangerous state (taking real money) requires a
 * deliberate action rather than being a default someone can forget to unset.
 * Production runs with these vars unset until the operator is registered to
 * receive and declare the income; local development sets test-mode keys in
 * `.env.local`.
 *
 * Callers must gate on this: `/upgrade` and the billing API routes 404 when it
 * returns false, so a dormant integration is indistinguishable from one that
 * was never deployed.
 */
export function isBillingConfigured(): boolean {
  return (
    !!process.env.STRIPE_SECRET_KEY &&
    !!process.env.STRIPE_WEBHOOK_SECRET &&
    !!process.env.STRIPE_PRICE_ID
  );
}

let client: Stripe | null = null;

/**
 * Lazily-constructed Stripe client. Lazy rather than module-scope so importing
 * this file is harmless when billing is unconfigured — a top-level `new
 * Stripe(undefined!)` would throw at build time on a production deploy that
 * deliberately has no keys.
 *
 * Throws if called while unconfigured; callers should have checked
 * `isBillingConfigured()` first.
 */
export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("Stripe is not configured (STRIPE_SECRET_KEY is unset)");
  }
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
}
