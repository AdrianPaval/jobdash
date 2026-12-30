import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";

const NOW = new Date("2026-06-15T10:00:00Z");

test.beforeEach(async ({ app }) => {
  await removeJobs(app);
  await app.DB.exec("UPDATE source SET enabled = 1");
  const catalog = buildFixtureCatalog({ count: 40, seed: 1, now: NOW });
  await app.DB.exec(catalogSql(createDb(app.DB), catalog));
});

test("a job on two sources is one row that links both, in the list and in its panel", async ({
  page,
  signInAs,
  messages,
}) => {
  await signInAs("user");
  await page.goto("/jobs?scope=global");
  const row = page.getByRole("row").filter({ hasText: messages.jobs.alsoOn }).first();
  const jobicy = row.getByRole("link", { name: /^Jobicy/ });
  const remoteOk = row.getByRole("link", { name: /^Remote OK/ });
  // One of them asks for a link that search engines follow.
  await expect(jobicy).toHaveAttribute("rel", "nofollow noopener");
  await expect(remoteOk).toHaveAttribute("rel", "noopener");
  await jobicy.focus();
  await expect(remoteOk).toHaveAttribute("tabindex", "0"); // the row is the current one now
  await page.keyboard.press("Tab");
  await expect(remoteOk).toBeFocused();

  await row.getByRole("link").first().click();
  const panel = page.getByRole("complementary", { name: messages.jobs.detail });
  await expect(panel).toContainText(messages.jobs.alsoOn);
  await expect(panel.getByRole("link", { name: /^Remote OK/ })).toHaveAttribute(
    "href",
    /^https:\/\/remoteok\.example\/jobs\//,
  );
  await expectAccessible(page);
  await expectNothingCutOff(page);
});

test("everybody can see where the jobs come from, from the rail and on a phone", async ({
  page,
  signInAs,
  messages,
}) => {
  await signInAs("user");
  await page.goto("/jobs?scope=global");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: messages.shell.sources })
    .press("Enter");
  await expect(page).toHaveURL("/sources");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.shell.sources);
  const remoteOk = page.getByRole("link", { name: /^Remote OK/ });
  await expect(remoteOk).toHaveAttribute("href", "https://remoteok.com");
  await expect(remoteOk).toHaveAttribute("rel", "noopener");
  await expect(page.getByRole("link", { name: /^We Work Remotely/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^iProgrammatori\.it/ })).toHaveAttribute(
    "href",
    "https://www.iprogrammatori.it",
  );
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/more");
  await page.getByRole("main").getByRole("link", { name: messages.shell.sources }).click();
  await expect(page).toHaveURL("/sources");
});

test("the owner sees how each source did in the last runs", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  await app.DB.exec(
    [
      "INSERT OR IGNORE INTO ingest_run (id, trigger, status, started_at) VALUES (900, 'cron', 'partial', 1781493420000);",
      "INSERT OR IGNORE INTO source_run (ingest_run_id, source_key, status, fetched, new, updated, closed, reopened, invalid, problem, duration_ms) VALUES (900, 'jobicy', 'ok', 1594, 35, 4, 12, 1, 0, NULL, 60000);",
      "INSERT OR IGNORE INTO source_run (ingest_run_id, source_key, status, fetched, new, updated, invalid, problem, duration_ms) VALUES (900, 'remoteok', 'failed', 0, 0, 0, 0, 'http_503', 60000);",
    ].join("\n"),
  );
  await signInAs("admin");
  await page.goto("/admin");
  const failed = page
    .getByRole("table", { name: "Remote OK" })
    .getByRole("row")
    .filter({ hasText: "http_503" });
  await expect(failed).toContainText(messages.runs.status.failed);
  await expect(page.getByRole("table", { name: "Jobicy" })).toContainText(/1[.,]?594/);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await signInAs("member");
  await page.goto("/admin");
  expect(await page.content()).not.toContain(messages.runs.switchAbout);
});

test("the owner switches a source off and on, and its jobs stay in Search", async ({
  page,
  signInAs,
  messages: { ingest, sources },
}) => {
  await signInAs("admin");
  await page.goto("/jobs?scope=global&q=");
  const found = await page.getByRole("row").count();
  await page.goto("/admin");
  const jobicy = page.getByRole("region", { name: "Jobicy" });
  const toggle = jobicy.getByRole("switch", { name: `${ingest.readDaily}: Jobicy` });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.press("Space");
  await expect(jobicy.getByRole("status")).toHaveText(ingest.isOff);
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(toggle.getByText(ingest.off, { exact: true })).toBeVisible();
  await expect(toggle.getByText(ingest.on, { exact: true })).toBeHidden();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await page.goto("/jobs?scope=global&q=");
  await expect(page.getByRole("row")).toHaveCount(found);
  await page.goto("/sources");
  await expect(page.getByRole("main")).toContainText(sources.off);

  await page.goto("/admin");
  await toggle.press("Enter");
  await expect(jobicy.getByRole("status")).toHaveText(ingest.isOn);
  await expect(toggle).toHaveAttribute("aria-checked", "true");
});

test("a source that waits for a permission has a disabled switch that says why", async ({
  page,
  signInAs,
  messages: { ingest, runs },
}) => {
  await signInAs("admin");
  await page.goto("/admin");
  for (const name of ["Adzuna", "4dayweek.io", "Remotive"]) {
    const toggle = page.getByRole("switch", { name: `${ingest.readDaily}: ${name}` });
    await expect(toggle).toBeDisabled();
    await expect(toggle).toHaveAccessibleDescription(runs.waitingAbout);
  }
});

test("jobs from companies' own boards and the Italian feed are found with Italy on and Remote off, and credited", async ({
  page,
  signInAs,
  messages: { ingest, jobs, runs },
}) => {
  await signInAs("admin");
  const row = page.getByRole("row").filter({ hasText: "Harbour Software Engineer" });
  const italian = page.getByRole("row").filter({ hasText: "Sviluppatore Lanterne Harbour" });
  // Outside production the companies are fictional too.
  await expect(async () => {
    await page.goto("/admin");
    await page.getByRole("button", { name: ingest.start }).press("Enter");
    // The jobs say that this run is done. The lines may be those of another journey's run.
    await page.goto("/jobs?scope=italy");
    await expect(row).toHaveCount(1, { timeout: 1_000 });
    await expect(italian).toHaveCount(1, { timeout: 1_000 });
    await page.goto("/admin");
    const done = page.locator("summary").filter({ hasText: runs.status.ok });
    await expect(done).toHaveCount(4, { timeout: 1_000 });
  }).toPass({ timeout: 30_000, intervals: [2_000] });

  // One line for each board, which opens to its runs.
  const line = page.locator("summary").filter({ hasText: "Cantiere Nove" });
  await expect(line).toContainText(runs.status.ok);
  const table = page.getByRole("table", { name: "Cantiere Nove" });
  await expect(table).toBeHidden();
  await line.focus();
  await page.keyboard.press("Enter");
  await expect(table).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await page.goto("/jobs?scope=remote-italy");
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: jobs.remote, exact: true }).press("Space");
  await expect(page).toHaveURL("/jobs?scope=italy");
  await expect(row).toContainText(jobs.workMode.hybrid);
  await expect(row.getByRole("link", { name: /^Velaria · via Ashby/ })).toHaveAttribute(
    "href",
    /^https:\/\/jobs\.ashby\.example\/velaria\//,
  );
  await expect(italian.getByRole("link", { name: /^iProgrammatori\.it/ })).toHaveAttribute(
    "href",
    /^https:\/\/iprogrammatori\.example\/lavoro\//,
  );
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await page.goto("/sources");
  const ashby = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: /^Ashby/ }) });
  await expect(ashby.getByRole("heading", { level: 3 })).toHaveText(["Mosaico", "Velaria"]);
  await expectAccessible(page);
  await expectNothingCutOff(page);
});
