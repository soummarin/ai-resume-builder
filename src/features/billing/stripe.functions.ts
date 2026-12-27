import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { UserError } from "@/lib/errors/user-error";
import { getSiteOrigin } from "@/lib/http/request-info";
import { trackServer } from "@/lib/session.server";

/**
 * Stripe checkout — BYOK scaffold.
 * CareerForge is free: no page links here, and both functions refuse to run until
 * STRIPE_SECRET_KEY and STRIPE_PRICE_PRO_MONTHLY are set.
 */
export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const secret = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PRICE_PRO_MONTHLY;
    if (!secret || !priceId) {
      throw new UserError("Paid plans are not available.");
    }

    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret, { httpClient: Stripe.createFetchHttpClient() });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", context.userId)
      .maybeSingle();

    const origin = getSiteOrigin();

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      customer: sub?.stripe_customer_id || undefined,
      client_reference_id: context.userId,
      metadata: { user_id: context.userId },
      subscription_data: { metadata: { user_id: context.userId } },
      success_url: `${origin}/dashboard?upgrade=success`,
      cancel_url: `${origin}/settings?upgrade=cancelled`,
      allow_promotion_codes: true,
    });

    await trackServer(context.supabase, "checkout_started");

    return { url: session.url };
  });

/**
 * Customer portal — manage / cancel subscription.
 */
export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new UserError("Paid plans are not available.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!sub?.stripe_customer_id) throw new UserError("No active subscription found.");

    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret, { httpClient: Stripe.createFetchHttpClient() });
    const origin = getSiteOrigin();
    const portal = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${origin}/dashboard`,
    });
    return { url: portal.url };
  });
