import { getViewer } from "@/lib/entitlements";
import { isBillingConfigured, getStripe } from "@/lib/stripe";
import { rateLimit } from "@/lib/rateLimit";
import { SITE_URL } from "@/lib/legal";

/**
 * Start a Stripe Checkout session for the signed-in user.
 *
 * Returns the hosted Checkout URL for the client to redirect to — card details
 * never touch this codebase.
 */
export async function POST() {
  // 404 rather than 503 while billing is off: a dormant integration should be
  // indistinguishable from one that was never deployed.
  if (!isBillingConfigured()) return new Response("Not found", { status: 404 });

  const viewer = await getViewer();
  if (!viewer.user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  if (!rateLimit(`stripe-checkout:${viewer.user.id}`, 10, 5 * 60_000)) {
    return Response.json(
      { error: "Too many checkout attempts. Try again in a few minutes." },
      { status: 429 },
    );
  }

  // Already paid — sending them through checkout again would create a second
  // subscription and bill them twice.
  if (viewer.tier === "paid") {
    return Response.json({ error: "You are already on the paid plan" }, { status: 409 });
  }

  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
      // Both are set deliberately: client_reference_id is convenient in the
      // Stripe dashboard, while metadata is what the webhook actually reads,
      // since it survives onto the objects the subscription events carry.
      client_reference_id: viewer.user.id,
      metadata: { supabase_user_id: viewer.user.id },
      subscription_data: { metadata: { supabase_user_id: viewer.user.id } },
      customer_email: viewer.user.email ?? undefined,
      success_url: `${SITE_URL}/components?upgraded=1`,
      cancel_url: `${SITE_URL}/upgrade`,
    });

    if (!session.url) throw new Error("Stripe returned a session without a URL");
    return Response.json({ url: session.url });
  } catch (e) {
    // Never surface raw Stripe errors: they can include account/config detail.
    console.error("[stripe/checkout] session creation failed:", e);
    return Response.json({ error: "Could not start checkout. Please try again." }, { status: 502 });
  }
}
