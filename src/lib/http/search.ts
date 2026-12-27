/** URL parameters are parsed by hand so the validation library stays out of the first download. */
export const idSearch = (search: Record<string, unknown>): { id?: string } =>
  typeof search.id === "string" ? { id: search.id } : {};

const MODES = ["signin", "signup", "forgot"] as const;
export type AuthMode = (typeof MODES)[number];

export function authSearch(search: Record<string, unknown>): {
  redirect?: string;
  mode?: AuthMode;
} {
  const mode = MODES.find((item) => item === search.mode);
  return {
    ...(typeof search.redirect === "string" && { redirect: search.redirect }),
    ...(mode && { mode }),
  };
}
