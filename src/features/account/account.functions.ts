import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { UserError } from "@/lib/errors/user-error";
import { assertDb } from "@/lib/session.server";

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const now = new Date();
    const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const [profile, usage] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id, display_name, headline, location, onboarded_at")
        .eq("id", context.userId)
        .maybeSingle(),
      context.supabase.from("usage_counters").select("feature, count").eq("period_start", month),
    ]);
    assertDb(profile.error, "Could not load your profile.");
    assertDb(usage.error, "Could not load your activity.");
    return {
      profile: profile.data,
      usage: Object.fromEntries((usage.data ?? []).map((row) => [row.feature, row.count])),
    };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        display_name: z.string().trim().max(120),
        headline: z.string().trim().max(200),
        location: z.string().trim().max(120),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({
        display_name: data.display_name || null,
        headline: data.headline || null,
        location: data.location || null,
      })
      .eq("id", context.userId);
    assertDb(error, "Could not save your profile.");
    return { ok: true };
  });

/** Everything stored about the signed-in user, read with their own permissions. */
export const exportMyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase;
    const id = context.userId;
    const parts = {
      profile: db.from("profiles").select("*").eq("id", id),
      subscription: db.from("subscriptions").select("plan, status, created_at").eq("user_id", id),
      documents: db.from("documents").select("*").eq("user_id", id),
      analyses: db.from("analyses").select("*").eq("user_id", id),
      interviews: db.from("interview_sessions").select("*").eq("user_id", id),
      portfolios: db.from("portfolios").select("*").eq("user_id", id),
      applications: db.from("applications").select("*").eq("user_id", id),
      usage: db.from("usage_counters").select("*").eq("user_id", id),
      activity: db.from("analytics_events").select("*").eq("user_id", id),
    };
    const entries = await Promise.all(
      Object.entries(parts).map(async ([name, query]) => {
        const { data, error } = await query;
        assertDb(error, "Your export could not be created. Please try again.");
        return [name, data] as const;
      }),
    );
    // Serialised here because the shape is only ever written to a file.
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        account: { id, email: context.claims.email ?? null },
        ...Object.fromEntries(entries),
      },
      null,
      2,
    );
  });

export const REAUTH_MINUTES = 10;
const REAUTH_MESSAGE = "For your security, sign in again before deleting your account.";

/** Seconds since the user actually proved who they are; token refreshes do not reset it. */
export function secondsSinceSignIn(claims: { amr?: unknown }, now = Date.now()): number {
  const times = (Array.isArray(claims.amr) ? claims.amr : []).flatMap((entry: unknown) =>
    typeof entry === "object" &&
    entry !== null &&
    "timestamp" in entry &&
    typeof entry.timestamp === "number"
      ? [entry.timestamp]
      : [],
  );
  return times.length ? now / 1000 - Math.max(...times) : Infinity;
}

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ confirm: z.literal("DELETE", "Type DELETE to confirm") }).parse(input),
  )
  .handler(async ({ context }) => {
    if (secondsSinceSignIn(context.claims) > REAUTH_MINUTES * 60)
      throw new UserError(REAUTH_MESSAGE);
    const { data: billing, error } = await context.supabase
      .from("subscriptions")
      .select("plan, stripe_subscription_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    assertDb(error, "Your account could not be deleted. Please try again.");
    if (billing?.plan === "pro" && billing.stripe_subscription_id)
      throw new UserError("Cancel your subscription before deleting your account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const removed = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    assertDb(removed.error, "Your account could not be deleted. Please try again.");
    return { ok: true };
  });
