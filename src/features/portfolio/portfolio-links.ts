import type { PortfolioLink } from "./portfolio.functions";

export function safeExternalUrl(value: unknown): string | null {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Reads "Label | https://address" lines. A bad line is reported instead of being dropped. */
export function parseLinks(text: string): PortfolioLink[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.lastIndexOf("|");
      const url = line.slice(at + 1).trim();
      if (!/^https?:\/\/\S+$/i.test(url))
        throw new Error(`This link needs a full address starting with https:// — “${line}”`);
      const label = at > 0 ? line.slice(0, at).trim() : new URL(url).hostname;
      return { label: label.slice(0, 40), url };
    });
}

export const linksToText = (links: PortfolioLink[]) =>
  links.map((link) => `${link.label} | ${link.url}`).join("\n");
