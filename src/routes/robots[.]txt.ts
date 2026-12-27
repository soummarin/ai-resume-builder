import { createFileRoute } from "@tanstack/react-router";
import { getSiteOrigin } from "@/lib/http/request-info";

const PRIVATE =
  "/dashboard /applications /interview /job-matching /portfolio /reports /settings /skills /reset-password /api/";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          [
            "User-agent: *",
            ...PRIVATE.split(" ").map((path) => `Disallow: ${path}`),
            "",
            `Sitemap: ${getSiteOrigin()}/sitemap.xml`,
            "",
          ].join("\n"),
          {
            headers: {
              "content-type": "text/plain; charset=utf-8",
              "cache-control": "public, max-age=3600",
            },
          },
        ),
    },
  },
});
