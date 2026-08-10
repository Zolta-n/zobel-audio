// Pure affiliate-link validation. Deliberately free of `server-only`, zod and
// any Supabase import so it can be unit-tested from the repo-root test suite
// (same split as web/lib/permissions.ts vs entitlements.ts).

/** Amazon storefronts: amazon.com, amazon.co.uk, amazon.de, … */
const AMAZON_HOST = /(^|\.)amazon\.[a-z]{2,}(\.[a-z]{2,})?$/i;
/** Amazon's own shortener. The associate tag lives inside the redirect target,
 *  so there is nothing to check on the URL itself. */
const AMAZON_SHORT_HOST = /(^|\.)amzn\.(to|eu)$/i;

/**
 * Validate a component's affiliate URL.
 *
 * Returns `null` when the URL is acceptable, or a human-readable reason when
 * it is not — the caller turns that into a 400.
 *
 * The rule that matters commercially: an Amazon link without a `tag=`
 * associate parameter still works for the visitor but earns nothing, and the
 * mistake is invisible once saved. Non-Amazon hosts are allowed through so
 * other affiliate programmes can be used later; they only have to be https.
 */
export function affiliateUrlProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "must be a valid URL";
  }

  if (url.protocol !== "https:") return "must use https";

  const isAmazon = AMAZON_HOST.test(url.hostname);
  const isAmazonShort = AMAZON_SHORT_HOST.test(url.hostname);

  if (isAmazon && !isAmazonShort && !url.searchParams.get("tag")) {
    return "Amazon links must include a `tag=` associate parameter, or the click earns nothing";
  }

  return null;
}
