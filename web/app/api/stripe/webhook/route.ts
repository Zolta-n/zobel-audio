import type Stripe from "stripe";
import { isBillingConfigured, getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase-admin";
import { tierForEvent } from "@/lib/billing";

/**
 * Stripe webhook — the ONLY writer of `profiles.tier`.
 *
 * That invariant is what makes the entitlement trustworthy: RLS lets a user
 * read their own profile but never write it (see db/schema.sql), so a user
 * cannot promote themselves. This route holds the service key and must
 * therefore treat its input as hostile — anyone can POST here.
 *
 * Security notes:
 * - The raw body is required for signature verification; `req.json()` would
 *   re-serialise and produce a different byte sequence, failing every check.
 * - Verification happens before any database work, so an unsigned or tampered
 *   payload can never reach a write.
 * - Handling is idempotent. Stripe retries on non-2xx and may deliver the same
 *   event more than once; every operation here is an idempotent upsert/update,
 *   so redelivery converges on the same state.
 */
export async function POST(req: Request) {
  if (!isBillingConfigured()) return new Response("Not found", { status: 404 });

  const signature = req.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 400 });

  const raw = await req.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      raw,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (e) {
    // Bad signature, replayed-beyond-tolerance timestamp, or malformed body.
    console.warn("[stripe/webhook] rejected an unverified payload:", (e as Error).message);
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  const tier = tierForEvent(event.type);
  // Acknowledge unhandled event types so Stripe stops retrying them.
  if (!tier) return Response.json({ received: true, ignored: event.type });

  const db = createServiceClient();

  try {
    if (tier === "paid") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.supabase_user_id ?? session.client_reference_id;
      const customerId = typeof session.customer === "string" ? session.customer : null;

      if (!userId) {
        // Nothing to act on, and retrying will not help — log loudly and 200
        // so it does not wedge the endpoint's retry queue.
        console.error("[stripe/webhook] checkout session had no supabase_user_id:", session.id);
        return Response.json({ received: true, warning: "no user id" });
      }

      const { error } = await db
        .from("profiles")
        .update({ tier: "paid", stripe_customer_id: customerId })
        .eq("id", userId);
      if (error) throw error;
    } else {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId =
        typeof subscription.customer === "string" ? subscription.customer : null;
      const userId = subscription.metadata?.supabase_user_id;

      // Prefer the metadata we set at checkout; fall back to the stored
      // customer mapping, which is why stripe_customer_id is persisted.
      const query = db.from("profiles").update({ tier: "free" });
      const { error } = userId
        ? await query.eq("id", userId)
        : customerId
          ? await query.eq("stripe_customer_id", customerId)
          : { error: new Error("subscription had neither user id nor customer id") };
      if (error) throw error;
    }
  } catch (e) {
    // 500 makes Stripe retry — correct for a transient database failure, and
    // safe because the handlers above are idempotent.
    console.error("[stripe/webhook] failed to apply", event.type, e);
    return Response.json({ error: "Failed to apply event" }, { status: 500 });
  }

  return Response.json({ received: true });
}
