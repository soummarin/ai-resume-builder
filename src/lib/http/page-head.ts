import { getSiteOrigin } from "./request-info";

export function socialMeta(title: string, description: string, type = "website") {
  const image = `${getSiteOrigin()}/brand/social-card.png`;
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: type },
    { property: "og:site_name", content: "CareerForge AI" },
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: "CareerForge AI, a workspace for your job search" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: image },
  ];
}

export function pageHead(title: string, description: string, options: { noindex?: boolean } = {}) {
  return {
    meta: [
      ...socialMeta(`${title} — CareerForge AI`, description),
      ...(options.noindex ? [{ name: "robots", content: "noindex" }] : []),
    ],
  };
}
