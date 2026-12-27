import { expect, open, PASSWORD, rest, signIn, test, token } from "./support/fixtures";

test("interview: answers and feedback survive a reload", async ({ page, account }) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/interview");
  await page.getByLabel(/role/i).first().fill("Frontend Engineer");
  await page.getByRole("button", { name: "Start interview" }).click();
  await expect(page.getByText("Tell me about a project.")).toBeVisible();
  await page.getByLabel("Your answer").fill("I built dashboards.");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("How do you test?")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("saved as you go");
  await page.reload();
  await expect(page.getByText("How do you test?")).toBeVisible();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByLabel("Your answer")).toHaveValue("I built dashboards.");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Get feedback" }).click();
  // One answer of three was given: 70.5 rounds to 71, the other two count as 0.
  await expect(page.getByText("Overall feedback score")).toBeVisible();
  await expect(page.getByText("24/100")).toBeVisible();
  await page.reload();
  await expect(page.getByText("24/100")).toBeVisible();
  await page.getByRole("button", { name: "Start a new session" }).click();
  await page.getByRole("button", { name: "Delete Frontend Engineer session" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No sessions yet")).toBeVisible();
});

test("portfolio: private draft, publish, edit, unpublish, delete", async ({
  page,
  account,
  browser,
}) => {
  const { email } = await account();
  const visitor = await (await browser.newContext()).newPage();
  await signIn(page, email);
  await open(page, "/portfolio");
  await page.getByRole("button", { name: "New portfolio" }).click();
  await page.getByLabel("Full name").fill("Maya Chen");
  await page.getByLabel(/^Email for your HTML export/).fill("private@example.test");
  await page.getByLabel("Projects").fill("Dashboards: customer dashboards in React");
  await page.getByLabel("Skills").fill("React [[ai:invent]]");
  await page.getByLabel(/^Links/).fill("example.com");
  await page.getByRole("button", { name: "Generate portfolio" }).click();
  await expect(page.getByRole("alert")).toContainText("https://");
  await page.getByLabel(/^Links/).fill("GitHub | https://github.com/example");
  await page.getByRole("button", { name: "Generate portfolio" }).click();

  await expect(page.getByText("Private draft")).toBeVisible();
  await expect(page.getByText(/Removed because/)).toContainText("Kubernetes");
  await page.getByRole("button", { name: "All portfolios" }).click();
  const slug = (await page.getByText(/^\/p\//).textContent())!.trim();
  await visitor.goto(slug);
  await expect(visitor.getByText("Maya Chen")).toHaveCount(0);

  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();
  await visitor.goto(slug);
  await expect(visitor.getByRole("heading", { name: "Maya Chen" })).toBeVisible();
  expect(await visitor.content()).not.toContain("private@example.test");

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Headline").fill("Edited headline");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByLabel("Preview")).toContainText("Edited headline");
  await visitor.reload();
  await expect(visitor.getByText("Edited headline")).toBeVisible();

  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText("Private draft")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("Edited headline")).toHaveCount(0);
  await page.getByRole("button", { name: "All portfolios" }).click();
  await page.getByRole("button", { name: /^Delete portfolio/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No portfolios yet")).toBeVisible();
  await visitor.context().close();
});

test("tracker: add, edit, move, get suggestions, delete", async ({ page, account }) => {
  const { email } = await account();
  await signIn(page, email);
  await open(page, "/applications");
  await page.getByRole("button", { name: "Add application" }).click();
  const form = page.getByRole("form", { name: "Add application" });
  await form.getByLabel("Company").fill("Globex");
  await form.getByLabel("Role").fill("Frontend Engineer");
  await form.getByLabel("Salary").fill("70k");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Globex · 70k")).toBeVisible();

  await page.getByRole("button", { name: "Edit Frontend Engineer at Globex" }).click();
  const edit = page.getByRole("form", { name: "Edit application" });
  await expect(edit.getByLabel("Salary")).toHaveValue("70k");
  await edit.getByLabel("Salary").fill("");
  await edit.getByLabel("Notes").fill("Spoke to the team");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Spoke to the team")).toBeVisible();
  await expect(page.getByText("70k")).toHaveCount(0);

  await page.getByLabel("Stage for Frontend Engineer").selectOption("assessment");
  await expect(page.getByLabel("Stage for Frontend Engineer")).toHaveValue("assessment");
  await page.getByRole("button", { name: "Suggest next actions" }).click();
  await expect(page.getByText("Send a follow-up")).toBeVisible();
  await expect(page.getByText("Ghost action")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Stage for Frontend Engineer")).toHaveValue("assessment");

  await page.getByRole("button", { name: "Delete Frontend Engineer at Globex" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Spoke to the team")).toBeVisible();
  await page.getByRole("button", { name: "Delete Frontend Engineer at Globex" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Spoke to the team")).toHaveCount(0);
});

test("one user cannot read or change another user's data", async ({ page, account, sql }) => {
  const [owner, other] = [await account(), await account()];
  const [doc] = await sql`
    insert into documents (user_id, kind, title, input, content)
    values (${owner.id}, 'resume', 'Private resume', '{}', '{}') returning id`;
  await sql`insert into applications (user_id, company, role) values (${owner.id}, 'Secret Corp', 'CTO')`;
  await sql`insert into portfolios (user_id, slug, full_name, email, is_published)
    values (${owner.id}, ${`p-${owner.id}`}, 'Owner', 'owner@example.test', true)`;
  await signIn(page, other.email);
  await open(page, `/resume?id=${doc.id}`);
  await expect(page.getByRole("alert")).toContainText("no longer exists");

  const jwt = await token(other.email);
  for (const table of ["documents", "applications", "analyses", "interview_sessions", "profiles"]) {
    const { body } = await rest(`${table}?select=*`, { token: jwt });
    expect(JSON.stringify(body), table).not.toContain(owner.id);
  }
  expect(
    (await rest(`documents?id=eq.${doc.id}`, { token: jwt, method: "PATCH", body: { title: "x" } }))
      .body,
  ).toEqual([]);
  expect((await rest(`documents?id=eq.${doc.id}`, { token: jwt, method: "DELETE" })).body).toEqual(
    [],
  );
  expect(
    (
      await rest("applications", {
        token: jwt,
        method: "POST",
        body: { user_id: owner.id, company: "x", role: "x" },
      })
    ).status,
  ).toBe(403);
  // Visitors may read a published page but not the owner's email or id.
  const slug = `portfolios?slug=eq.p-${owner.id}`;
  expect((await rest(`${slug}&select=full_name`)).body).toEqual([{ full_name: "Owner" }]);
  for (const column of ["email", "user_id", "*"])
    expect((await rest(`${slug}&select=${column}`)).status, column).toBe(401);
  expect(await sql`select title from documents where id = ${doc.id}`).toMatchObject([
    { title: "Private resume" },
  ]);
});

test("signing out leaves nothing of the previous user behind", async ({ page, account, sql }) => {
  const [first, second] = [await account(), await account()];
  await sql`insert into applications (user_id, company, role) values (${first.id}, 'First Corp', 'Engineer')`;
  await signIn(page, first.email);
  await open(page, "/ats");
  await page.getByLabel("Your resume").fill("Private draft text");
  await open(page, "/applications");
  await expect(page.getByText("First Corp")).toBeVisible();
  await open(page, "/settings");
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await expect(page).toHaveURL(/\/$/);
  await signIn(page, second.email);
  await open(page, "/ats");
  await expect(page.getByLabel("Your resume")).toHaveValue("");
  await open(page, "/applications");
  await expect(page.getByText("First Corp")).toHaveCount(0);
});

test("export everything, then delete the account for good", async ({ page, account, sql }) => {
  const { id, email } = await account();
  await sql`insert into applications (user_id, company, role) values (${id}, 'Globex', 'Engineer')`;
  await sql`insert into analyses (user_id, kind, title, score, result) values (${id}, 'ats', 'Report', 50, '{}')`;
  await sql`insert into portfolios (user_id, slug, full_name, is_published) values (${id}, ${`d-${id}`}, 'Deleted Person', true)`;
  await signIn(page, email);
  await open(page, "/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export my data" }).click();
  const stream = await (await download).createReadStream();
  let text = "";
  for await (const chunk of stream) text += chunk;
  const data = JSON.parse(text) as Record<string, unknown[]>;
  expect(data.applications).toHaveLength(1);
  expect(data.analyses).toHaveLength(1);

  await page.getByRole("button", { name: "Delete my account" }).click();
  const submit = page.getByRole("button", { name: "Delete permanently" });
  await page.getByLabel("Your password").fill("wrong password");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("That password is not correct.");
  await page.getByLabel("Your password").fill(PASSWORD);
  await submit.click();
  await expect(page).toHaveURL(/\/$/);

  for (const table of [
    "applications",
    "analyses",
    "portfolios",
    "analytics_events",
    "usage_counters",
  ])
    expect(await sql`select 1 from ${sql(table)} where user_id = ${id}`, table).toHaveLength(0);
  expect(await sql`select 1 from profiles where id = ${id}`).toHaveLength(0);
  await page.goto(`/p/d-${id}`);
  await expect(page.getByText("Deleted Person")).toHaveCount(0);
  await open(page, "/auth");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Invalid login credentials");
});
