// Pro waitlist: input validation and the insert. No `server-only` or `@/`
// imports, so the repo-root test suite can exercise it with a fake client.

import { z } from "zod";

export const PRICE_ANSWERS = ["3", "5", "8", "nothing"] as const;
export type PriceAnswer = (typeof PRICE_ANSWERS)[number];

export const PRICE_LABELS: Record<PriceAnswer, string> = {
  "3": "€3",
  "5": "€5",
  "8": "€8",
  nothing: "Nothing",
};

export const WAITLIST_SOURCES = ["verdict", "saved-limit-prompt", "nav", "direct"] as const;
export type WaitlistSource = (typeof WAITLIST_SOURCES)[number];

/** Any value outside the known list is recorded as "direct". */
export function normalizeSource(raw: unknown): WaitlistSource {
  return (WAITLIST_SOURCES as readonly string[]).includes(raw as string)
    ? (raw as WaitlistSource)
    : "direct";
}

export const waitlistSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  price: z.enum(PRICE_ANSWERS),
  source: z.string().max(40).optional(),
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;

/** The slice of the Supabase client the insert needs. */
export interface WaitlistDb {
  from(table: "pro_waitlist"): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: { code?: string; message: string } | null }>;
  };
}

export type InsertResult = { ok: true; stored: boolean } | { ok: false; error: string };

/**
 * Store an entry. A repeated email (unique index on lower(email), Postgres
 * 23505) counts as success with stored=false, so the caller shows the same
 * thank-you and nobody can probe which addresses are already listed.
 *
 * No `.select()` after the insert: RLS lets anyone insert but nobody except
 * the service role read, so asking for the row back would fail.
 */
export async function insertWaitlistEntry(
  db: WaitlistDb,
  input: WaitlistInput,
  userId: string | null,
): Promise<InsertResult> {
  const { error } = await db.from("pro_waitlist").insert({
    email: input.email,
    price_answer: input.price,
    source: normalizeSource(input.source),
    user_id: userId,
  });
  if (!error) return { ok: true, stored: true };
  if (error.code === "23505") return { ok: true, stored: false };
  return { ok: false, error: error.message };
}
