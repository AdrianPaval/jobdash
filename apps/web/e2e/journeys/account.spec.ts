import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";

test.beforeEach(async ({ app }) => {
  await app.DB.exec("DELETE FROM user; DELETE FROM rate_limit;");
});

for (const role of ["admin", "member", "user"] as const) {
  test(`every layout says that the ${role} is signed in, and Account says with which email`, async ({
    page,
    app,
    messages: t,
    signInAs,
  }) => {
    test.slow(); // it checks the page in both themes and at every width
    await signInAs(role);
    const { email = "" } = (await app.DB.prepare("SELECT email FROM user").first()) ?? {};
    const name = t.admin.role[role];
    for (const [width, isEmailShown] of [
      [1366, true],
      [820, false],
      [390, false],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/jobs");
      const shown = page.getByText(name, { exact: true }).filter({ visible: true });
      await expect(shown, `at ${width}px`).toHaveCount(1);
      const box = await page.getByText(String(email)).filter({ visible: true }).boundingBox();
      expect((box?.width ?? 0) > 1, `the email at ${width}px`).toBe(isEmailShown);
    }

    await page.goto("/more");
    await page.locator("main").getByRole("link", { name: t.shell.account }).click();
    await expect(page.getByRole("heading", { level: 1, name: t.shell.account })).toBeVisible();
    const who = page.getByRole("region", { name: t.account.signedInAs });
    await expect(who).toContainText(String(email));
    await expect(who).toContainText(name);
    await expect(who.getByRole("button", { name: t.shell.signOut, exact: true })).toBeVisible();
    await expectAccessible(page);
    await expectNothingCutOff(page);
    await expectBigTargets(page.locator("main"));
  });
}

test("the owner reaches the invites from the rail, from More and from Account", async ({
  page,
  messages: t,
  signInAs,
}) => {
  await signInAs("admin");
  const title = page.getByRole("heading", { level: 1, name: t.admin.invites });
  await page.goto("/jobs");
  const nav = page.getByRole("navigation", { name: t.shell.mainNavigation });
  const inRail = nav.getByRole("link", { name: t.admin.invites, exact: true });
  await inRail.click();
  await expect(title).toBeVisible();
  await expect(inRail).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: t.invites.create }).click();
  await expect(page.getByRole("heading", { name: t.invites.ready })).toBeVisible();
  await page.goto("/account");
  const invites = page.getByRole("region", { name: t.account.invites });
  await expect(invites.getByText(/^1 /)).toBeVisible();
  await invites.getByRole("link", { name: t.account.open }).click();
  await expect(title).toBeVisible();

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/more");
  await page.locator("main").getByRole("link", { name: t.admin.invites, exact: true }).click();
  await expect(title).toBeVisible();
});

test("nobody else is told that there is a page of invites", async ({
  page,
  messages: t,
  signInAs,
}) => {
  for (const role of ["user", "member"] as const) {
    await signInAs(role);
    for (const path of ["/account", "/more"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.content()).not.toContain("/admin/");
      expect(await page.content()).not.toContain(t.account.open);
    }
  }
});
