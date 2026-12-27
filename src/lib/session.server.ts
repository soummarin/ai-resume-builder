import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { UserError } from "@/lib/errors/user-error";
import { reportError } from "@/lib/errors/monitoring";

type Db = SupabaseClient<Database>;
export type AiFeature =
  | "resume"
  | "ats"
  | "cover_letter"
  | "interview"
  | "portfolio"
  | "job_match"
  | "skills"
  | "next_actions"
  | "extract";

function describeWait(seconds: number): string {
  if (seconds < 90) return `${seconds} seconds`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} minutes`;
  return `${Math.round(seconds / 3600)} hours`;
}

/** Spends one AI request of the signed-in user. Fails closed: no quota check, no AI call. */
export async function consumeQuota(db: Db, feature: AiFeature): Promise<void> {
  const { data, error } = await db.rpc("consume_ai_quota", { p_feature: feature });
  const quota = data?.[0];
  if (error || !quota) throw new Error(`consume_ai_quota: ${error?.message ?? "no row"}`);
  if (!quota.allowed)
    throw new UserError(
      `You have reached the AI request limit. Try again in ${describeWait(quota.retry_after_seconds)}.`,
    );
}

/** Product analytics. Never names companies, roles or people, and never fails the request. */
export async function trackServer(
  db: Db,
  event: string,
  properties: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  const { error } = await db.rpc("track_event", { p_event: event, p_properties: properties });
  if (error) reportError(new Error(`track_event ${event}: ${error.message}`));
}

/** Throws a short user message and keeps the database detail for monitoring. */
export function assertDb(error: { message: string } | null, userMessage: string): void {
  if (!error) return;
  reportError(new Error(`${userMessage} ${error.message}`));
  throw new UserError(userMessage);
}

/** Validated plain data is always JSON; TypeScript cannot see that through zod output types. */
export const toJson = (value: unknown) => value as NonNullable<Json>;
