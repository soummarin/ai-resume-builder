import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "@/lib/errors/error-page";
import { toUserMessage, UserError } from "@/lib/errors/user-error";
import { reportError } from "@/lib/errors/monitoring";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    reportError(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

/** Internal details stay in the logs; the browser only receives messages written for people. */
const safeErrorMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (!(error instanceof Error)) throw error; // redirects and notFound are plain objects
    const { message, unexpected } = toUserMessage(error);
    if (unexpected) reportError(error);
    throw new UserError(message);
  }
});

export const startInstance = createStart(() => ({
  functionMiddleware: [safeErrorMiddleware, attachSupabaseAuth],
  requestMiddleware: [errorMiddleware],
}));
