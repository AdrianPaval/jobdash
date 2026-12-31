import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";

const NOW = new Date("2026-06-15T10:00:00Z");

test.beforeEach(async ({ app }) => {
  await removeJobs(app);
  await app.DB.exec(
    "UPDATE source SET enabled = 1, purge_requested_at = NULL, purge_worked_at = NULL",
  );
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

test("everybody can see where the jobs come from, from Account, also on a phone", async ({
  page,
  signInAs,
  messages,
}) => {
  await signInAs("user");
  await page.goto("/jobs?scope=global");
  const rail = page.getByRole("navigation", { name: messages.shell.mainNavigation });
  await expect(rail.getByRole("link", { name: messages.shell.sources })).toHaveCount(0);
  // It stands at the foot of the rail, outside its list of pages.
  const account = page.getByRole("link", { name: messages.shell.account, exact: true });
  await account.press("Enter");
  const section = page.getByRole("region", { name: messages.account.sources.title });
  await section.getByRole("link", { name: messages.account.sources.open }).press("Enter");
  await expect(page).toHaveURL("/sources");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.shell.sources);
  await expect(account).toHaveAttribute("aria-current", "page");
  expect(await page.content(), "only the owner manages them").not.toContain("/admin");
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
  await page.getByRole("link", { name: messages.shell.backToAccount }).click();
  await expect(page).toHaveURL("/account");
  await section.getByRole("link", { name: messages.account.sources.open }).click();
  await expect(page).toHaveURL("/sources");
});

test("the owner finds both pages of the sources together, away from the invites", async ({
  page,
  signInAs,
  messages: { account, admin, ingest, shell, sources },
}) => {
  await signInAs("admin");
  await page.goto("/account");
  const section = page.getByRole("region", { name: account.sources.title });
  await section.getByRole("link", { name: account.sources.manage }).press("Enter");
  await expect(page).toHaveURL("/admin");
  await expect(page).toHaveTitle(new RegExp(account.sources.manage));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shell.sources);
  const tabs = page.getByRole("navigation", { name: shell.sources });
  await expect(tabs.getByRole("link")).toHaveText([admin.sources.overview, admin.sources.manage]);
  await expect(page.getByRole("button", { name: ingest.start })).toBeVisible();

  await tabs.getByRole("link", { name: admin.sources.overview }).press("Enter");
  await expect(page).toHaveURL("/sources");
  await expect(page.getByText(sources.about)).toBeVisible();
  await expect(tabs.getByRole("link", { name: admin.sources.overview })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await page.goto("/admin/invites");
  const people = page.getByRole("navigation", { name: admin.pages });
  await expect(people.getByRole("link")).toHaveText([admin.invites, admin.users]);
  await page.getByRole("link", { name: shell.backToAccount }).press("Enter");
  await expect(page).toHaveURL("/account");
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

test("the owner purges a source: its jobs leave Search, and a saved one stays with who saved it", async ({
  page,
  app,
  signInAs,
  messages: { applyNext, errors, ingest },
}) => {
  const fill = (text: string) => text.replaceAll("{name}", "Jobicy");
  const listed = await app.DB.prepare(
    "SELECT j.id, j.title FROM job j JOIN posting p ON p.job_id = j.id WHERE j.closed_at IS NULL GROUP BY j.id HAVING count(*) = 1 AND min(p.source_key) = 'jobicy' ORDER BY j.id LIMIT 1",
  ).first<{ id: number; title: string }>();
  if (!listed) throw new Error("The catalog has no job that only Jobicy lists");
  const left = () =>
    app.DB.prepare("SELECT count(*) AS n FROM posting WHERE source_key = 'jobicy'").first("n");
  expect(await left()).toBeGreaterThan(0);

  await signInAs("admin");
  // The owner saved it too: one browser is enough to see both sides.
  await app.DB.prepare(
    "INSERT INTO application (id, user_id, job_id, status, sort_order, created_at, updated_at) SELECT 'purged-1', id, ?, 'saved', 1, 0, 0 FROM user WHERE role = 'admin'",
  )
    .bind(listed.id)
    .run();
  await page.goto("/admin");
  const jobicy = page.getByRole("region", { name: "Jobicy" });
  await jobicy.getByRole("button", { name: fill(ingest.purge) }).press("Enter");
  const name = jobicy.getByLabel(fill(ingest.purgeType));
  await expect(name).toBeFocused();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));
  await name.fill("Remote OK");
  await name.press("Enter");
  await expect(jobicy.getByRole("alert")).toHaveText(errors.wrong_name);

  // As if they had signed in 16 minutes ago.
  const age = (minutes: number) =>
    app.DB.prepare(
      "UPDATE session SET created_at = created_at - ? WHERE user_id = (SELECT id FROM user WHERE role = 'admin')",
    )
      .bind(minutes * 60_000)
      .run();
  await age(16);
  await name.fill("Jobicy");
  await name.press("Enter");
  await expect(jobicy.getByRole("alert")).toHaveText(errors.sign_in_again);
  expect(await left()).toBeGreaterThan(0);
  await age(-16);
  await name.press("Enter");
  await expect(
    jobicy.getByText(ingest.purgeStarted).or(jobicy.getByText(ingest.purging)),
  ).toBeVisible();

  // The ingest Worker does it, in its own time.
  await expect.poll(left, { timeout: 30_000 }).toBe(0);
  await expect(async () => {
    await page.reload();
    await expect(jobicy.getByRole("button", { name: fill(ingest.purge) })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await expect(jobicy.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await page.goto(`/jobs?scope=global&q=${encodeURIComponent(listed.title)}`);
  await expect(page.getByRole("link", { name: /^Jobicy/ })).toHaveCount(0);
  await page.goto("/apply-next");
  const saved = page.locator("[data-saved='purged-1']");
  await expect(saved).toContainText(listed.title);
  await expect(saved).toContainText(applyNext.external);
  await expectAccessible(page);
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
    // By its title: the boards' jobs can fill the first page.
    await page.goto("/jobs?q=lanterne&scope=italy");
    await expect(italian).toHaveCount(1, { timeout: 1_000 });
    await page.goto("/admin");
    const done = page.locator("summary").filter({ hasText: runs.status.ok });
    await expect(done).toHaveCount(6, { timeout: 1_000 });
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
  await expect(
    page.getByRole("link", { name: /^Pontile Studio · via Recruitee/ }).first(),
  ).toHaveAttribute("href", /^https:\/\/pontile-studio\.recruitee\.example\/o\//);
  await expect(
    page.getByRole("link", { name: /^Altopiano · via Workable/ }).first(),
  ).toHaveAttribute("href", /^https:\/\/apply\.workable\.example\/j\//);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await page.goto("/jobs?q=lanterne&scope=italy");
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
