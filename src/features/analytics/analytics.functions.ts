import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { trackServer } from "@/lib/session.server";

/** The only events a browser may report. Everything else is recorded where it happens. */
export const trackEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        event: z.enum(["signin_completed", "resume_upload"]),
        method: z.enum(["email", "google", "pdf", "docx", "txt", "scan"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await trackServer(context.supabase, data.event, { method: data.method });
    return { ok: true };
  });
