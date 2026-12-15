import { test } from "node:test";
import assert from "node:assert/strict";
import {
  insertWaitlistEntry,
  waitlistSchema,
  normalizeSource,
  type WaitlistDb,
} from "../web/lib/waitlist";

function fakeDb(error: { code?: string; message: string } | null) {
  const rows: Record<string, unknown>[] = [];
  const db: WaitlistDb = {
    from: () => ({
      insert: async (row) => { rows.push(row); return { error }; },
    }),
  };
  return { db, rows };
}

test("schema normalizes email and accepts only the four price answers", () => {
  const ok = waitlistSchema.safeParse({ email: "  Zed@Example.COM ", price: "5", source: "nav" });
  assert.ok(ok.success);
  assert.equal(ok.data.email, "zed@example.com");
  assert.equal(waitlistSchema.safeParse({ email: "x@y.z", price: "12" }).success, false);
  assert.equal(waitlistSchema.safeParse({ email: "not-an-email", price: "3" }).success, false);
  assert.equal(waitlistSchema.safeParse({ price: "3" }).success, false);
});

test("insert stores the mapped row", async () => {
  const { db, rows } = fakeDb(null);
  const res = await insertWaitlistEntry(db, { email: "a@b.co", price: "nothing", source: "verdict" }, "u1");
  assert.deepEqual(res, { ok: true, stored: true });
  assert.deepEqual(rows, [{ email: "a@b.co", price_answer: "nothing", source: "verdict", user_id: "u1" }]);
});

test("unknown source is recorded as direct", async () => {
  const { db, rows } = fakeDb(null);
  await insertWaitlistEntry(db, { email: "a@b.co", price: "3", source: "evil" }, null);
  assert.equal(rows[0]?.source, "direct");
  assert.equal(rows[0]?.user_id, null);
  assert.equal(normalizeSource(undefined), "direct");
  assert.equal(normalizeSource("saved-limit-prompt"), "saved-limit-prompt");
});

test("duplicate email counts as success without storing", async () => {
  const { db } = fakeDb({ code: "23505", message: "duplicate key" });
  assert.deepEqual(await insertWaitlistEntry(db, { email: "a@b.co", price: "8" }, null), { ok: true, stored: false });
});

test("other database errors are reported", async () => {
  const { db } = fakeDb({ code: "42501", message: "permission denied" });
  assert.deepEqual(await insertWaitlistEntry(db, { email: "a@b.co", price: "8" }, null), { ok: false, error: "permission denied" });
});
