import { createFileRoute } from "@tanstack/react-router";
import type Stripe from "stripe";
import { reportError } from "@/lib/errors/monitoring";

export const Route = createFileRoute("/api/public/webhooks/stripe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.STRIPE_SECRET_KEY;
        const whSecret = process.env.STRIPE_WEBHOOK_SECRET;
        if (!secret || !whSecret) {
          return new Response("Stripe not configured", { status: 503 });
        }

        const signature = request.headers.get("stripe-signature");
        if (!signature) return new Response("Missing signature", { status: 400 });

        const body = await request.text();

        const { default: StripeClient } = await import("stripe");
        const stripe = new StripeClient(secret, {
          httpClient: StripeClient.createFetchHttpClient(),
        });

        let event: Stripe.Event;
        try {
          event = await stripe.webhooks.constructEventAsync(body, signature, whSecret);
        } catch {
          return new Response("Invalid signature", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        async function upsertFromSubscription(sub: Stripe.Subscription) {
          let userId: string | undefined = sub.metadata?.user_id;
          if (!userId && sub.customer && typeof sub.customer !== "string") {
            if (!sub.customer.deleted) userId = sub.customer.metadata?.user_id;
          }
          if (!userId && typeof sub.customer === "string") {
            const cust = await stripe.customers.retrieve(sub.customer);
            if (!cust.deleted) userId = cust.metadata?.user_id;
          }
          if (!userId) return;
          const isActive = sub.status === "active" || sub.status === "trialing";
          const periodEnd = sub.items.data[0]?.current_period_end;
          const { error } = await supabaseAdmin.from("subscriptions").upsert(
            {
              user_id: userId,
              plan: isActive ? "pro" : "free",
              status: sub.status,
              stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
              stripe_subscription_id: sub.id,
              current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
            },
            { onConflict: "user_id" },
          );
          // A failed write must return 500 so that Stripe delivers the event again.
          if (error) throw new Error(`subscriptions: ${error.message}`);
        }

        try {
          switch (event.type) {
            case "checkout.session.completed": {
              const session = event.data.object as Stripe.Checkout.Session;
              const userId =
                (session.metadata?.user_id as string | undefined) ||
                (session.client_reference_id as string | undefined);
              if (userId && session.subscription) {
                const subId =
                  typeof session.subscription === "string"
                    ? session.subscription
                    : session.subscription.id;
                const sub = await stripe.subscriptions.retrieve(subId);
                await upsertFromSubscription(sub);
              }
              break;
            }
            case "customer.subscription.created":
            case "customer.subscription.updated":
            case "customer.subscription.deleted": {
              await upsertFromSubscription(event.data.object);
              break;
            }
            case "invoice.payment_failed": {
              const parent = event.data.object.parent?.subscription_details?.subscription;
              const subId = typeof parent === "string" ? parent : parent?.id;
              if (subId) {
                const sub = await stripe.subscriptions.retrieve(subId);
                await upsertFromSubscription(sub);
              }
              break;
            }
            default:
              break;
          }
        } catch (err) {
          reportError(err, { stripe_event: event.type });
          return new Response("Handler error", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
