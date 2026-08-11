import { test } from "node:test";
import assert from "node:assert/strict";
import { affiliateUrlProblem } from "../admin/lib/affiliate";

test("accepts an Amazon link carrying an associate tag", () => {
  assert.equal(
    affiliateUrlProblem("https://www.amazon.com/dp/B08N5WRWNW?tag=zobel-20"),
    null,
  );
});

test("accepts non-US Amazon storefronts with a tag", () => {
  for (const host of ["www.amazon.co.uk", "www.amazon.de", "amazon.com.au"]) {
    assert.equal(
      affiliateUrlProblem(`https://${host}/dp/B08N5WRWNW?tag=zobel-21`),
      null,
      host,
    );
  }
});

test("rejects an Amazon link with no tag — it would earn nothing", () => {
  const problem = affiliateUrlProblem("https://www.amazon.com/dp/B08N5WRWNW");
  assert.match(problem ?? "", /tag=/);
});

test("rejects an Amazon link whose tag is present but empty", () => {
  const problem = affiliateUrlProblem("https://www.amazon.com/dp/B08N5WRWNW?tag=");
  assert.match(problem ?? "", /tag=/);
});

test("allows amzn.to short links, whose tag is inside the redirect", () => {
  assert.equal(affiliateUrlProblem("https://amzn.to/3xYzAbC"), null);
});

test("allows non-Amazon https links for other affiliate programmes", () => {
  assert.equal(affiliateUrlProblem("https://www.crutchfield.com/p_123/thing.html"), null);
});

test("rejects http and other non-https schemes", () => {
  assert.equal(affiliateUrlProblem("http://www.amazon.com/dp/X?tag=zobel-20"), "must use https");
  assert.equal(affiliateUrlProblem("javascript:alert(1)"), "must use https");
});

test("rejects a non-URL string", () => {
  assert.equal(affiliateUrlProblem("not a url"), "must be a valid URL");
});

test("does not treat a lookalike host as Amazon", () => {
  // notamazon.com is not an Amazon storefront, so no tag is required — but it
  // must not be silently accepted *as* Amazon either. Allowed as a generic
  // https affiliate host.
  assert.equal(affiliateUrlProblem("https://notamazon.com/dp/X"), null);
  // A subdomain of amazon.com IS Amazon, and does need a tag.
  assert.match(affiliateUrlProblem("https://smile.amazon.com/dp/X") ?? "", /tag=/);
});
