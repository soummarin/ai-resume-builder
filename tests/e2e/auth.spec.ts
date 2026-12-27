import { makeDocx } from "../support/documents";
import {
  expect,
  lastMail,
  open,
  PASSWORD,
  POSTING,
  RESUME,
  signIn,
  test,
} from "./support/fixtures";

test("sign up, confirm by email, onboard with a DOCX and keep the first score", async ({
  page,
  sql,
}) => {
  const email = `new-${Date.now()}@example.test`;
  await open(page, "/auth?mode=signup");
  await page.getByLabel("Full name").fill("Maya Chen");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create free account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Send again" }).click();
  await expect(page.getByRole("button", { name: "Sent again" })).toBeDisabled();

  await page.goto(await lastMail(email));
  await expect(page).toHaveURL(/\/dashboard/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name *").fill("Maya Chen");
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.locator("input[type=file]").setInputFiles({
    name: "cv.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from(makeDocx(RESUME.split("\n"))),
  });
  await expect(dialog.getByLabel(/Resume text/)).toHaveValue(/Acme GmbH/);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByLabel(/Job description/).fill(POSTING);
  await dialog.getByRole("button", { name: "Estimate my alignment" }).click();
  await expect(dialog.getByText("Your estimated alignment")).toBeVisible();
  const [row] = await sql`
    select a.score, p.onboarded_at from analyses a join profiles p on p.id = a.user_id
    join auth.users u on u.id = p.id where u.email = ${email}`;
  await expect(dialog.getByText(`${row.score}/100`)).toBeVisible();
  expect(row.onboarded_at).not.toBeNull();
  await dialog.getByRole("button", { name: "Go to dashboard" }).click();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("main")).toContainText(String(row.score));
});

test("protected pages ask for sign-in and return afterwards", async ({ page, account }) => {
  const { email } = await account();
  await open(page, "/applications");
  await expect(page).toHaveURL(/\/auth\?.*redirect/);
  await signIn(page, email, PASSWORD, page.url());
  await expect(page).toHaveURL(/\/applications$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Applications Tracker" })).toBeVisible();
});

test("Google sign-in returns to the page the visitor came from", async ({ page }) => {
  await open(page, "/auth?redirect=/reports");
  const request = page.waitForRequest(/\/auth\/v1\/authorize/);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const url = new URL((await request).url());
  expect(url.searchParams.get("provider")).toBe("google");
  await expect(page).toHaveURL(/\/reports$/);
  await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
});

test("explains a wrong password", async ({ page, account }) => {
  const { email } = await account();
  await open(page, "/auth");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Invalid login credentials");
});

test("password reset works once", async ({ page, account }) => {
  const { email } = await account();
  await open(page, "/auth");
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const link = await lastMail(email);
  await page.goto(link);
  await page.getByLabel(/^New password/).fill("a brand new password");
  await page.getByLabel("Repeat the new password").fill("something different");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  await page.getByLabel("Repeat the new password").fill("a brand new password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toContainText("Your password was changed");

  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  await expect(page.getByRole("alert")).toContainText("expired or was already used");
  await signIn(page, email, "a brand new password");
});
