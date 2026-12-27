/**
 * Error monitoring through any Sentry-compatible service, enabled by SENTRY_DSN (server) and
 * VITE_SENTRY_DSN (browser). Without a DSN errors only reach the console. It posts the public
 * envelope format directly, which avoids shipping a large SDK for a single feature.
 */
export type Dsn = { endpoint: string; dsn: string };

export function parseDsn(value: string | undefined): Dsn | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const project = url.pathname.split("/").filter(Boolean).pop();
    if (!url.username || !project) return null;
    const query = `sentry_version=7&sentry_client=careerforge%2F1.0&sentry_key=${url.username}`;
    return { dsn: value, endpoint: `${url.origin}/api/${project}/envelope/?${query}` };
  } catch {
    return null;
  }
}

/** Error text can quote user input, so addresses, tokens and long numbers never leave the app. */
export function scrub(text: string): string {
  return text
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]")
    .replace(/([?&#](?:access_token|refresh_token|code|token)=)[^&\s]+/gi, "$1[token]")
    .replace(/\+?\d[\d\s().-]{8,}\d/g, "[number]")
    .slice(0, 2000);
}

export function buildEnvelope(error: unknown, target: Dsn, context: Record<string, string>) {
  const known = error instanceof Error ? error : new Error(String(error));
  const id = crypto.randomUUID().replace(/-/g, "");
  const now = new Date().toISOString();
  const event = {
    event_id: id,
    timestamp: now,
    platform: "javascript",
    level: "error",
    environment: import.meta.env.MODE,
    tags: context,
    exception: { values: [{ type: known.name, value: scrub(known.message) }] },
    extra: { stack: scrub(known.stack ?? "") },
  };
  return [{ event_id: id, sent_at: now, dsn: target.dsn }, { type: "event" }, event]
    .map((part) => JSON.stringify(part))
    .join("\n");
}

export function reportError(error: unknown, context: Record<string, string> = {}): void {
  console.error(error);
  const server = typeof window === "undefined";
  const target = parseDsn(server ? process.env.SENTRY_DSN : import.meta.env.VITE_SENTRY_DSN);
  if (!target) return;
  void fetch(target.endpoint, {
    method: "POST",
    body: buildEnvelope(error, target, { runtime: server ? "server" : "browser", ...context }),
    keepalive: !server,
  }).catch(() => {});
}
