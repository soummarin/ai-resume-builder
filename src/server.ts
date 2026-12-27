import "@/lib/errors/error-capture";

import { consumeLastCapturedError } from "@/lib/errors/error-capture";
import { renderErrorPage } from "@/lib/errors/error-page";
import { reportError } from "@/lib/errors/monitoring";
import { NONCE_HEADER } from "@/lib/http/request-info";
import { securityHeaders } from "@/lib/http/security-headers";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

const errorResponse = () =>
  new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  reportError(consumeLastCapturedError() ?? new Error("h3 swallowed an SSR error"));
  return errorResponse();
}

async function render(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  try {
    const handler = await getServerEntry();
    return await normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx));
  } catch (error) {
    reportError(error);
    return errorResponse();
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    // The dev server injects its own inline scripts.
    if (!import.meta.env.PROD) return render(request, env, ctx);

    const nonce = crypto.randomUUID().replace(/-/g, "");
    const headers = new Headers(request.headers);
    headers.set(NONCE_HEADER, nonce); // always overwritten, never taken from the client
    const response = await render(new Request(request, { headers }), env, ctx);
    const secured = new Headers(response.headers);
    const added = securityHeaders({
      nonce,
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
      sentryDsn: import.meta.env.VITE_SENTRY_DSN,
    });
    for (const [name, value] of Object.entries(added)) secured.set(name, value);
    // Pages differ per nonce, and server function responses are personal.
    if (!secured.has("cache-control")) secured.set("cache-control", "private, no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: secured,
    });
  },
};
