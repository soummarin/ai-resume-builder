import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const NONCE_HEADER = "x-csp-nonce";

/** The per-request nonce set in src/server.ts; TanStack adds it to every script it renders. */
export const getNonce = createIsomorphicFn()
  .server(() => getRequest()?.headers.get(NONCE_HEADER) ?? undefined)
  .client(() => document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.content);

/** Absolute site address, needed for social images, robots.txt and the sitemap. */
export const getSiteOrigin = createIsomorphicFn()
  .server(() => {
    const configured = process.env.PUBLIC_APP_URL;
    const request = getRequest();
    return (configured || (request ? new URL(request.url).origin : "")).replace(/\/+$/, "");
  })
  .client(() => window.location.origin);
