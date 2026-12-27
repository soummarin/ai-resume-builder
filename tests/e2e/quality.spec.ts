import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, open, signIn, test } from "./support/fixtures";

const PUBLIC = [
  "/",
  "/resume",
  "/ats",
  "/cover-letter",
  "/auth",
  "/auth?mode=signup",
  "/reset-password",
  "/privacy",
  "/terms",
];
const PRIVATE = [
  "/dashboard",
  "/applications",
  "/interview",
  "/job-matching",
  "/skills",
  "/portfolio",
  "/reports",
  "/settings",
];

async function audit(page: Page, name: string) {
  // Colours are measured, so entry animations must be over.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (item) =>
          item.playState !== "running" || item.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(
      violations.map((item) => `${item.id}: ${item.nodes.map((node) => node.target).join(" | ")}`),
      `accessibility: ${name}`,
    )
    .toEqual([]);
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect.soft(overflow, `${name} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

async function check(page: Page, path: string) {
  await open(page, path);
  await audit(page, path);
  await expect.soft(page.getByRole("heading", { level: 1 }), `h1 of ${path}`).toHaveCount(1);
}

test("public pages are accessible and fit small screens", async ({ page }) => {
  test.slow();
  for (const path of PUBLIC) await check(page, path);
});

test("workspace pages are accessible and fit small screens", async ({ page, account, sql }) => {
  test.slow();
  const { id, email } = await account();
  await sql`insert into applications (user_id, company, role, notes) values (${id}, 'A company with quite a long name GmbH', 'Senior Frontend Engineer', 'Notes')`;
  await sql`insert into analyses (user_id, kind, title, score, result) values (${id}, 'ats', 'Frontend report', 62, '{"verdict":"Fine"}')`;
  await sql`insert into portfolios (user_id, slug, full_name, headline) values (${id}, ${`q-${id}`}, 'Maya Chen', 'Engineer')`;
  await signIn(page, email);
  for (const path of PRIVATE) await check(page, path);
});

test("dialogs, editors and results are accessible and fit small screens", async ({
  page,
  account,
  sql,
}) => {
  test.slow();
  const fresh = await account({ onboarded: false });
  await signIn(page, fresh.email);
  await expect(page.getByRole("dialog")).toBeVisible();
  await audit(page, "onboarding");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const resume = {
    summary: "Frontend engineer.",
    experience: [{ role: "Engineer", company: "Acme", period: "2021 - 2024", bullets: ["Built"] }],
    education: [{ degree: "BSc", school: "TU Munich", period: "2018" }],
    skills: { technical: ["React"], soft: ["Teaching"] },
    projects: [{ name: "Tool", description: "A tool.", tech: ["React"] }],
  };
  const input = { fullName: "Maya Chen", certifications: "AWS, 2024" };
  const [doc] = await sql`insert into documents (user_id, kind, title, input, content)
    values (${fresh.id}, 'resume', 'My resume', ${sql.json(input)}, ${sql.json(resume)}) returning id`;
  await open(page, `/resume?id=${doc.id}`);
  await expect(page.locator("article")).toContainText("TU Munich");
  await audit(page, "saved resume");
  await page.getByRole("button", { name: "Edit" }).click();
  await audit(page, "resume editor");
  await page.getByRole("button", { name: /^Delete/ }).click();
  await audit(page, "delete dialog");

  await sql`insert into applications (user_id, company, role) values (${fresh.id}, 'Globex', 'Engineer')`;
  await open(page, "/applications");
  await page.getByRole("button", { name: "Edit Engineer at Globex" }).click();
  await audit(page, "application form");
  await sql`insert into portfolios (user_id, slug, full_name, headline, about, skills, projects, is_published)
    values (${fresh.id}, ${`a-${fresh.id}`}, 'Maya Chen', 'Engineer', 'About', ${sql.json(["React"])},
      ${sql.json([{ name: "Tool", tagline: "Small", description: "A tool", tech: ["React"], impact: "Used" }])}, true)`;
  for (const theme of ["aurora", "noir", "sunset"]) {
    await sql`update portfolios set theme = ${theme} where user_id = ${fresh.id}`;
    await open(page, `/p/a-${fresh.id}`);
    await audit(page, `public portfolio, ${theme}`);
  }
});

test("mobile navigation reaches the workspace", async ({ page, account }) => {
  const { email } = await account();
  await page.setViewportSize({ width: 390, height: 800 });
  await signIn(page, email);
  await page
    .getByRole("button", { name: /menu|sidebar|navigation/i })
    .first()
    .click();
  await page
    .getByRole("link", { name: /Applications|Tracker/ })
    .last()
    .click();
  await expect(page).toHaveURL(/\/applications/);
});

test("security headers, robots and sitemap", async ({ request }) => {
  const home = await request.get("/");
  const headers = home.headers();
  expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[0-9a-f]{32}'/);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  const html = await home.text();
  expect(html).toMatch(/<meta property="og:image" content="http[^"]+\/brand\/social-card\.png"/);
  expect((await request.get("/brand/social-card.png")).status()).toBe(200);
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: http://127.0.0.1:4390/sitemap.xml",
  );
  expect(await (await request.get("/sitemap.xml")).text()).toContain(
    "<loc>http://127.0.0.1:4390/ats</loc>",
  );
  expect((await request.get("/does-not-exist")).status()).toBe(404);
  expect(
    (await request.post("/api/public/webhooks/stripe", { data: "{}" })).status(),
  ).toBeGreaterThanOrEqual(400);
});
