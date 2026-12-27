/** Shared text matching, used for both keyword scoring and fact checking. */

export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010-\u2015]/g, "-")
    .toLowerCase();
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-term match that understands C++, C#, Node.js, accents and simple plurals. */
export function containsTerm(text: string, term: string): boolean {
  const body = escape(normalize(term).trim()).replace(/\s+/g, "[\\s-]+");
  if (!body) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?:e?s)?(?![\\p{L}\\p{N}+#])`, "u").test(
    normalize(text),
  );
}

export function words(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu) ?? [];
}

/** Numbers in canonical form: "1,200" and "1200" are equal, "40%" is "40". */
export function numbers(text: string): string[] {
  return (text.match(/\d+(?:[.,\u00a0\u202f']\d+)*/g) ?? []).map((value) =>
    value
      .replace(/[,\u00a0\u202f'](?=\d{3}(?!\d))/g, "")
      .replace(",", ".")
      .replace(/^0+(?=\d)/, ""),
  );
}

const SCALE: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  millions: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  billions: 1e9,
};
const QUANTITY =
  /([$€£]\s?)?(\d+(?:[.,\u00a0\u202f']\d+)*)(?:\s?(k|thousand|m|millions?|bn?|billions?)(?![\p{L}\p{N}]))?(\s?(?:%|percent\b|per cent\b|pour cent\b)|\s?(?:[$€£]|(?:usd|eur|gbp|dollars?|euros?|pounds?)\b))?/giu;

/**
 * Amounts with their meaning, so "2 developers" is no evidence for "$2M" or "2%".
 * `value` is the scaled number, `unit` is "%" or "$" (any currency) when one is given.
 */
export function quantities(text: string): { value: string; unit: "" | "%" | "$" }[] {
  return [...text.matchAll(QUANTITY)].map(([, money, digits, scale, suffix]) => {
    const amount = Number(numbers(digits)[0]);
    const percent = /%|cent/i.test(suffix ?? "");
    const scaled = amount * (SCALE[scale?.toLowerCase() ?? ""] ?? 1);
    return {
      value: Number.isFinite(scaled) ? String(Number(scaled.toPrecision(12))) : digits,
      unit: percent ? "%" : money || suffix ? "$" : "",
    };
  });
}
