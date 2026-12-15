import { NextRequest } from "next/server";
import { parseBody } from "@/lib/validation";
import { rateLimit } from "@/lib/rateLimit";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { insertWaitlistEntry, waitlistSchema, type WaitlistDb } from "@/lib/waitlist";

/**
 * Join the Pro waitlist. Inserts with the visitor's own (anon or session)
 * client: RLS allows inserts only, and the user id is taken from the session,
 * never from the request body.
 *
 * Responds { ok: true, stored } either way for a valid request, so a repeated
 * address gets the same thank-you as a new one.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`pro-waitlist:${ip}`, 10, 10 * 60_000)) {
    return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  const { data, error: parseError } = await parseBody(req, waitlistSchema);
  if (parseError) return parseError;

  if (!isSupabaseConfigured()) {
    return Response.json({ error: "The waitlist is not available right now." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const { data: auth } = await supabase.auth.getUser();
  const result = await insertWaitlistEntry(
    supabase as unknown as WaitlistDb,
    data,
    auth.user?.id ?? null,
  );
  if (!result.ok) {
    console.error("[pro-waitlist] insert failed:", result.error);
    return Response.json({ error: "Could not save your entry. Please try again later." }, { status: 500 });
  }
  return Response.json({ ok: true, stored: result.stored });
}
