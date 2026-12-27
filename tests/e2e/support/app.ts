import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { APP_PORT, APP_URL } from "./ports";

const TYPES: Record<string, string> = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

/** Serves the real production bundle: static files first, then the Worker's fetch handler. */
export async function startApp(output: string): Promise<{ stop: () => void }> {
  const worker = (
    (await import(pathToFileURL(join(output, "server/index.mjs")).href)) as {
      default: { fetch: (request: Request, env: object, ctx: object) => Promise<Response> };
    }
  ).default;
  const root = join(output, "public");
  const ctx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} };

  const server: Server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", APP_URL);
      const file = join(root, normalize(decodeURIComponent(url.pathname)));
      if (file.startsWith(root) && existsSync(file) && statSync(file).isFile())
        return res
          .writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" })
          .end(readFileSync(file));
      const body = ["GET", "HEAD"].includes(req.method ?? "GET") ? undefined : Readable.toWeb(req);
      const request = new Request(url, {
        method: req.method,
        headers: Object.entries(req.headers).flatMap(([name, value]) =>
          value === undefined ? [] : [[name, String(value)] as [string, string]],
        ),
        body: body as ReadableStream | undefined,
        duplex: "half",
      } as RequestInit);
      Object.defineProperty(request, "ip", { value: undefined, writable: true });
      const response = await worker.fetch(request, {}, ctx);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body as never).pipe(res);
      else res.end();
    })().catch((error: unknown) => {
      console.error("[e2e app]", error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise<void>((done, reject) => {
    server.once("error", reject);
    server.listen(APP_PORT, "127.0.0.1", done);
  });
  return {
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
