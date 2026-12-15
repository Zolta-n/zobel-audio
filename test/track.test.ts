import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { track, worstLinkVerdict, isFirstSignIn } from "../web/lib/track";

const g = globalThis as unknown as { window?: unknown };
afterEach(() => { delete g.window; });

test("track is a no-op without window (server render)", () => {
  assert.doesNotThrow(() => track("signup"));
});

test("track is a no-op when window.plausible is missing", () => {
  g.window = {};
  assert.doesNotThrow(() => track("chain_saved"));
});

test("track forwards event and props to window.plausible", () => {
  const calls: unknown[][] = [];
  g.window = { plausible: (...a: unknown[]) => calls.push(a) };
  track("chain_checked", { verdict: "warn", components: 3 });
  track("signup");
  assert.deepEqual(calls, [
    ["chain_checked", { props: { verdict: "warn", components: 3 } }],
    ["signup", undefined],
  ]);
});

test("track never throws, even if plausible or localStorage throw", () => {
  g.window = {
    plausible: () => { throw new Error("boom"); },
    get localStorage(): unknown { throw new Error("denied"); },
  };
  assert.doesNotThrow(() => track("learn_read", { slug: "x" }));
});

test("worstLinkVerdict: fail > warn > pass, info counts as pass", () => {
  assert.equal(worstLinkVerdict([{ verdict: "pass" }, { verdict: "info" }]), "pass");
  assert.equal(worstLinkVerdict([{ verdict: "warn" }, { verdict: "pass" }]), "warn");
  assert.equal(worstLinkVerdict([{ verdict: "warn" }, { verdict: "fail" }]), "fail");
  assert.equal(worstLinkVerdict([]), "pass");
});

test("isFirstSignIn: only when the email was confirmed just now", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(isFirstSignIn({ email_confirmed_at: "2026-12-15T11:59:30Z" }, now), true);
  assert.equal(isFirstSignIn({ email_confirmed_at: "2026-12-01T10:00:00Z" }, now), false);
  assert.equal(isFirstSignIn({ email_confirmed_at: null }, now), false);
  assert.equal(isFirstSignIn(null, now), false);
});

test("debug log: every call is logged when the script URL is unset, none when set", (t) => {
  const logged: unknown[][] = [];
  t.mock.method(console, "info", (...a: unknown[]) => { logged.push(a); });
  const saved = process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL;
  try {
    g.window = {};
    delete process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL;
    track("component_viewed", { category: "dac" });
    assert.deepEqual(logged, [["[track]", "component_viewed", { category: "dac" }]]);

    process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL = "https://plausible.io/js/pa-test.js";
    track("signup");
    assert.equal(logged.length, 1);

    g.window = { localStorage: { getItem: (k: string) => (k === "track_debug" ? "1" : null) } };
    track("signup");
    assert.equal(logged.length, 2);
  } finally {
    if (saved === undefined) delete process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL;
    else process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL = saved;
  }
});
