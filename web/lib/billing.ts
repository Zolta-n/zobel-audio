// Pure billing predicates. Deliberately free of `server-only`, the Stripe SDK
// and any Supabase import so they can be unit-tested from the repo-root test
// suite (same split as permissions.ts vs entitlements.ts).

// Relative, not the `@/` alias: this module is unit-tested from the repo-root
// suite, whose tsconfig does not resolve Next's path aliases.
import type { Tier } from "./permissions";

/**
 * Which tier, if any, a Stripe webhook event should move the user to.
 *
 * `null` means "ignore this event" — Stripe sends many event types and the
 * endpoint must not treat an unrecognised one as a reason to change
 * entitlements in either direction. Only these two are acted on:
 *
 * - `checkout.session.completed` — payment succeeded, grant access.
 * - `customer.subscription.deleted` — subscription ended (cancelled, or
 *   expired after repeated payment failure), revoke access.
 *
 * Deliberately NOT acted on: `invoice.payment_failed`. Stripe retries failed
 * payments over a dunning window, and revoking on the first failure would
 * punish a user whose card simply needed retrying. The subscription's eventual
 * deletion is the authoritative end-of-access signal.
 */
export function tierForEvent(eventType: string): Tier | null {
  switch (eventType) {
    case "checkout.session.completed":
      return "paid";
    case "customer.subscription.deleted":
      return "free";
    default:
      return null;
  }
}

/**
 * Human-readable reason a free user was bounced from a paid route, keyed by
 * the `?upgrade=` param those redirects already set.
 *
 * Returns null for an absent or unrecognised value so a hand-typed query
 * string cannot inject arbitrary copy into the page.
 */
export function upgradeReason(param: string | null | undefined): string | null {
  switch (param) {
    case "add":
      return "Adding a component to the catalog needs a paid plan.";
    case "recollect":
      return "Re-collecting specs for a component needs a paid plan.";
    default:
      return null;
  }
}
