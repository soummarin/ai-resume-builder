import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import postgres, { type Sql } from "postgres";
import { ANON_KEY, BACKEND_URL } from "./ports";

export { expect };
export const PASSWORD = "correct horse battery";
export type Account = { id: string; email: string };

export const RESUME = `Maya Chen
maya.chen@example.com | +49 30 1234567 | Berlin

Experience
Frontend Engineer, Acme GmbH, 2021 - 2024
Built customer dashboards in React and TypeScript.

Education
BSc Computer Science, TU Munich, 2018

Skills
React, TypeScript, Jest`;
export const POSTING =
  "Senior Frontend Engineer at Globex. We need React, TypeScript, GraphQL and Docker experience.";

type Fixtures = {
  sql: Sql;
  /** Creates a confirmed user who has finished onboarding, unless told otherwise. */
  account: (options?: { onboarded?: boolean }) => Promise<Account>;
  /** Every browser error fails the test: CSP violations, exceptions, hydration errors. */
  noBrowserErrors: void;
};

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  sql: async ({}, use) => {
    const sql = postgres(process.env.E2E_DB_URL!, { max: 1, onnotice: () => {} });
    await use(sql);
    await sql.end();
  },
  account: async ({ sql }, use) => {
    await use(async ({ onboarded = true } = {}) => {
      const email = `user-${randomUUID().slice(0, 8)}@example.test`;
      const [{ id }] = await sql<{ id: string }[]>`
        insert into auth.users (email, password, confirmed_at, raw_user_meta_data)
        values (${email}, ${PASSWORD}, now(), ${sql.json({ full_name: "Maya Chen" })}) returning id`;
      if (onboarded) await sql`update profiles set onboarded_at = now() where id = ${id}`;
      return { id, email };
    });
  },
  noBrowserErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        // Failed requests are asserted through what the user sees, not through the console.
        if (message.type() === "error" && !message.text().startsWith("Failed to load resource"))
          errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

/** Server-rendered forms accept input before React is attached; wait until it is. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

export async function signIn(page: Page, email: string, password = PASSWORD, path = "/auth") {
  await open(page, path);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/auth/);
}

export async function lastMail(to: string): Promise<string> {
  let link = "";
  await expect
    .poll(async () => {
      const list = (await (
        await fetch(`${BACKEND_URL}/mail?to=${encodeURIComponent(to)}`)
      ).json()) as { link: string }[];
      link = list.at(-1)?.link ?? "";
      return link;
    })
    .not.toBe("");
  return link;
}

/** Calls the REST API directly, the way an attacker with a valid login would. */
export async function rest(
  path: string,
  options: { token?: string; method?: string; body?: object } = {},
) {
  const response = await fetch(`${BACKEND_URL}/rest/v1/${path}`, {
    method: options.method ?? "GET",
    headers: {
      authorization: `Bearer ${options.token ?? ANON_KEY}`,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: options.body && JSON.stringify(options.body),
  });
  return { status: response.status, body: (await response.json()) as unknown };
}

export async function token(email: string, password = PASSWORD): Promise<string> {
  const response = await fetch(`${BACKEND_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return ((await response.json()) as { access_token: string }).access_token;
}
