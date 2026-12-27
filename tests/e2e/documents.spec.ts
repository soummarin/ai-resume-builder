import { makePdf } from "../support/documents";
import { expect, open, POSTING, RESUME, signIn, test } from "./support/fixtures";

test("resume: upload a PDF, generate, edit, reload and delete", async ({ page, account }) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/resume");
  await page.getByLabel("Full name *").fill("Maya Chen");
  await page.locator("input[type=file]").setInputFiles({
    name: "cv.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(makePdf(RESUME.split("\n").filter(Boolean))),
  });
  await expect(page.getByLabel(/^Experience/)).toHaveValue(/Acme GmbH/);
  await page.getByLabel("Projects").fill("[[ai:invent]]");
  await page.getByRole("button", { name: "Generate resume" }).click();

  const preview = page.getByLabel("Resume preview");
  await expect(preview.getByText("Frontend Engineer — Acme GmbH")).toBeVisible();
  await expect(preview.getByText(/Removed because we could not find it/)).toContainText("Google");
  await expect(preview.locator("article")).not.toContainText("Google");
  await expect(page).toHaveURL(/id=/);

  await preview.getByRole("button", { name: "Edit" }).click();
  await preview.getByLabel("Summary").fill("Edited by hand.");
  await preview.getByRole("button", { name: "Save changes" }).click();
  await expect(preview.locator("article")).toContainText("Edited by hand.");
  await page.reload();
  await expect(preview.locator("article")).toContainText("Edited by hand.");

  await page
    .getByLabel("Your resumes")
    .getByRole("button", { name: /^Delete/ })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
  await expect(page).not.toHaveURL(/id=/);
});

test("cover letter: invented claims are removed, edits survive a reload", async ({
  page,
  account,
}) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/cover-letter");
  await page.getByLabel("Full name").fill("Maya Chen");
  await page.getByLabel("Target role").fill("Frontend Engineer");
  await page.getByLabel("Company").fill("Globex");
  await page.getByLabel(/^Your resume/).fill(RESUME);
  await page.getByLabel(/^Job description/).fill(`${POSTING} [[ai:invent]]`);
  await page.getByRole("button", { name: "Generate cover letter" }).click();
  const result = page.getByLabel("Cover letter result");
  await expect(result.locator("article")).toContainText("customer dashboards in React");
  await expect(result.locator("article")).not.toContainText("PhD");
  await expect(result.getByText(/Removed because/)).toContainText("PhD");
  await result.getByRole("button", { name: "Edit" }).click();
  await result.getByRole("textbox", { name: /^Letter/ }).fill("My own words.");
  await result.getByRole("button", { name: "Save changes" }).click();
  await expect(result.locator("article")).toHaveText("My own words.");
  await page.reload();
  await expect(result.locator("article")).toHaveText("My own words.");
});

test("ATS: visitors keep their text through sign-in, and the report is saved", async ({
  page,
  account,
}) => {
  const { email } = await account();
  await open(page, "/ats");
  await page.getByLabel("Your resume").fill(RESUME);
  await page.getByLabel("Job description").fill(POSTING);
  await expect(page.getByRole("button", { name: "Analyze alignment" })).toBeDisabled();
  const link = page
    .getByRole("main")
    .or(page.locator("body"))
    .getByRole("link", { name: "Sign in" })
    .last();
  await link.click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/ats/);
  await expect(page.getByLabel("Your resume")).toHaveValue(RESUME);
  await page.getByRole("button", { name: "Analyze alignment" }).click();
  await expect(page.getByText("A reasonable match with some gaps.")).toBeVisible();
  await expect(page.getByText("graphql", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Reports" }).last().click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
});

for (const [mode, message] of [
  ["malformed", "The AI returned an unusable response. Nothing was saved."],
  ["down", "The AI service is temporarily unavailable. Nothing was saved."],
  ["credits", "The AI service is temporarily unavailable. Nothing was saved."],
])
  test(`AI failure (${mode}) shows a message and saves nothing`, async ({ page, account, sql }) => {
    const { id, email } = await account();
    await signIn(page, email);
    await open(page, "/ats");
    await page.getByLabel("Your resume").fill(`${RESUME} [[ai:${mode}]]`);
    await page.getByLabel("Job description").fill(POSTING);
    await page.getByRole("button", { name: "Analyze alignment" }).click();
    await expect(page.getByRole("alert")).toContainText(message, { timeout: 20_000 });
    await expect(page.getByText("/100")).toHaveCount(0);
    expect(await sql`select 1 from analyses where user_id = ${id}`).toHaveLength(0);
    await expect(page.getByLabel("Your resume")).toHaveValue(/Maya Chen/);
  });

test("the AI limit is explained", async ({ page, account, sql }) => {
  const { id, email } = await account();
  await sql`insert into ai_requests (user_id) select ${id} from generate_series(1, 6)`;
  await signIn(page, email);
  await open(page, "/skills");
  await page.getByLabel("Target role").fill("Data Analyst");
  await page
    .getByLabel("Your skills and experience")
    .fill("React and TypeScript for several years");
  await page.getByRole("button", { name: "Analyze skills" }).click();
  await expect(page.getByRole("alert")).toContainText(
    /reached the AI request limit. Try again in \d+ seconds/,
  );
});

test("job match and skills analyses are saved as reports", async ({ page, account }) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/job-matching");
  await page.getByLabel("Opportunity name").fill("Globex frontend");
  await page.getByLabel("Resume or professional experience").fill(RESUME);
  await page.getByLabel("Job description").fill(POSTING);
  await page.getByRole("button", { name: "Analyze job match" }).click();
  await expect(page.getByText("Most requirements are covered.")).toBeVisible();
  await open(page, "/skills");
  await page.getByLabel("Target role").fill("Data Analyst");
  await page.getByLabel("Your skills and experience").fill(RESUME);
  await page.getByRole("button", { name: "Analyze skills" }).click();
  await expect(page.getByText("Strong in frontend work.")).toBeVisible();
  await open(page, "/reports");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(3);
});

test("a scanned CV is transcribed on the server", async ({ page, account }) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/ats");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(makePdf([])),
    });
  await expect(page.getByLabel("Your resume")).toHaveValue(/Acme GmbH/);
  await expect(page.getByRole("status")).toContainText("Please check it for mistakes");
});

test("a damaged file is explained", async ({ page }) => {
  await open(page, "/ats");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "cv.docx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("PK\u0003\u0004 broken"),
    });
  await expect(page.getByRole("alert")).toContainText("could not be read");
});
