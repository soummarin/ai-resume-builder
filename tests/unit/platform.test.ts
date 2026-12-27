import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { secondsSinceSignIn } from "@/features/account/account.functions";
import { GENERIC_ERROR, SESSION_ERROR, toUserMessage, UserError } from "@/lib/errors/user-error";
import { buildEnvelope, parseDsn, reportError, scrub } from "@/lib/errors/monitoring";
import { linksToText, parseLinks, safeExternalUrl } from "@/features/portfolio/portfolio-links";
import { renderPortfolioHTML } from "@/features/portfolio/portfolio-html";
import { safeRedirect } from "@/features/auth/redirect";
import { authSearch, idSearch } from "@/lib/http/search";
import { securityHeaders } from "@/lib/http/security-headers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("redirects after sign-in", () => {
  it.each(["/ats", "/resume?id=1", "/reports#x"])("keeps %s", (path) => {
    expect(safeRedirect(path)).toBe(path);
  });
  it.each([
    undefined,
    "",
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/\t/evil.test",
    "javascript:alert(1)",
    "/auth?redirect=/auth",
  ])("refuses %s", (path) => expect(safeRedirect(path)).toBe("/dashboard"));
});

describe("URL parameters", () => {
  it("ignores values of the wrong type", () => {
    expect(idSearch({ id: "a", x: 1 })).toEqual({ id: "a" });
    expect(idSearch({ id: ["a"] })).toEqual({});
    expect(authSearch({ mode: "signup", redirect: "/ats" })).toEqual({
      mode: "signup",
      redirect: "/ats",
    });
    expect(authSearch({ mode: "admin", redirect: 5 })).toEqual({});
  });
});

describe("error messages", () => {
  it("hides internals and flags them for monitoring", () => {
    expect(toUserMessage(new Error('relation "profiles" does not exist'))).toEqual({
      message: GENERIC_ERROR,
      unexpected: true,
    });
  });
  it("passes on messages written for users", () => {
    expect(toUserMessage(new UserError("Try later")).message).toBe("Try later");
    expect(toUserMessage(new Error("Unauthorized: Invalid token")).message).toBe(SESSION_ERROR);
  });
  it("names the field of a validation error", () => {
    const { error } = z
      .object({ jobDescription: z.string().min(5, "Too short") })
      .safeParse({ jobDescription: "x" });
    expect(toUserMessage(error)).toEqual({
      message: 'Please check "job description": Too short',
      unexpected: false,
    });
  });
});

describe("error monitoring", () => {
  const dsn = "https://abc123@errors.example.com/42";
  it("builds the endpoint from the DSN and ignores invalid ones", () => {
    expect(parseDsn(dsn)?.endpoint).toMatch(
      /^https:\/\/errors\.example\.com\/api\/42\/envelope\/\?.*sentry_key=abc123/,
    );
    for (const bad of [undefined, "", "nope", "https://errors.example.com/42"])
      expect(parseDsn(bad)).toBeNull();
  });
  it("removes personal data", () => {
    const text = scrub(
      "maya@example.com failed with eyJhbGciOi.eyJzdWIi.sig at /x?code=secret&a=1, +49 30 1234567",
    );
    expect(text).toBe("[email] failed with [token] at /x?code=[token]&a=1, [number]");
  });
  it("sends an envelope only when configured", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn(async () => new Response());
    vi.stubGlobal("fetch", send);
    vi.stubEnv("SENTRY_DSN", "");
    reportError(new Error("x"));
    expect(send).not.toHaveBeenCalled();
    vi.stubEnv("SENTRY_DSN", dsn);
    reportError(new Error("x"));
    expect(send).toHaveBeenCalledOnce();
    const lines = buildEnvelope(new Error("boom"), parseDsn(dsn)!, {})
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(lines[2].exception.values[0]).toEqual({ type: "Error", value: "boom" });
  });
});

describe("account deletion", () => {
  it("measures the time since a real sign-in", () => {
    const now = 1_000_000_000;
    expect(secondsSinceSignIn({ amr: [{ method: "password", timestamp: 999_990 }] }, now)).toBe(10);
    for (const claims of [{}, { amr: [] }, { amr: ["pwd"] }])
      expect(secondsSinceSignIn(claims, now)).toBe(Infinity);
  });
});

describe("security headers", () => {
  it("allow only the app, its nonce and its own backends", () => {
    const policy = securityHeaders({
      nonce: "n1",
      supabaseUrl: "https://db.example.co",
      sentryDsn: "https://k@s.example/1",
    })["Content-Security-Policy"];
    expect(policy).toContain("script-src 'self' 'nonce-n1';");
    expect(policy).toContain(
      "connect-src 'self' https://db.example.co wss://db.example.co https://s.example;",
    );
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toMatch(/script-src[^;]*unsafe/);
  });
});

describe("portfolio links and export", () => {
  it("reads links and reports a bad line", () => {
    const links = parseLinks("GitHub | https://github.com/a\n\nhttps://example.com/x");
    expect(links).toEqual([
      { label: "GitHub", url: "https://github.com/a" },
      { label: "example.com", url: "https://example.com/x" },
    ]);
    expect(parseLinks(linksToText(links))).toEqual(links);
    expect(() => parseLinks("Site | example.com")).toThrow(/https/);
  });
  it("escapes everything in the HTML export", () => {
    const evil = '<img src=x onerror="alert(1)">';
    const html = renderPortfolioHTML({
      full_name: evil,
      headline: evil,
      about: evil,
      email: '"><script>',
      theme: "aurora",
      links: [
        { label: evil, url: "javascript:alert(1)" },
        { label: evil, url: "https://ok.example" },
      ],
      skills: [evil],
      projects: [{ name: evil, description: evil, tech: [evil], impact: evil }],
      experience: [{ role: evil, company: "", period: evil, summary: evil }],
    });
    expect(html).not.toMatch(/<img|<script|javascript:/);
    expect(html).toContain("https://ok.example");
    expect(safeExternalUrl("data:text/html,x")).toBeNull();
  });
});
