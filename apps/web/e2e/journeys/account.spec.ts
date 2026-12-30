import { readFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";
import { addUser, PASSWORD, totp } from "../../src/server/auth/testing/accounts";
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

test("the owner reaches the invites from Account", async ({ page, messages: t, signInAs }) => {
  await signInAs("admin");
  await page.goto("/admin/invites");
  const role = page.getByText(t.admin.role.admin, { exact: true }).filter({ visible: true });
  await expect(role, "the owner's pages say it too").toHaveCount(1);
  await page.getByRole("button", { name: t.invites.create }).click();
  await expect(page.getByRole("heading", { name: t.invites.ready })).toBeVisible();
  await page.getByRole("link", { name: t.shell.account, exact: true }).click();
  const invites = page.getByRole("region", { name: t.account.invites });
  await expect(invites.getByText(/^1 /)).toBeVisible();
  await invites.getByRole("link", { name: t.account.open }).click();
  await expect(page.getByRole("heading", { level: 1, name: t.admin.invites })).toBeVisible();
});

test("nobody else is told that there is a page of invites", async ({
  page,
  messages: t,
  signInAs,
}) => {
  for (const role of ["user", "member"] as const) {
    await signInAs(role);
    for (const [path, name] of [
      ["/account", t.shell.account],
      ["/more", t.shell.more],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      expect(await page.content()).not.toContain("/admin");
      expect(await page.content()).not.toContain(t.account.open);
    }
  }
});

test("a member changes the password, downloads their data, deletes the account, and can't sign in", async ({
  page,
  app,
  messages: t,
}) => {
  test.slow(); // it checks the page in both themes and at every width
  const email = "ada@example.com";
  const NEW_PASSWORD = "another-horse-battery";
  await addUser(app, await hashPassword(PASSWORD), email, "member");
  const signIn = async (password: string) => {
    await page.getByLabel(t.signIn.email).fill(email);
    await page.getByLabel(t.signIn.password).fill(password);
    await page.getByRole("button", { name: t.signIn.signIn }).click();
  };
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/sign-in");
  await signIn(PASSWORD);
  await expect(page).toHaveURL(/\/jobs\?scope=/);

  await page.goto("/account");
  await button(t.accountSettings.changePassword).click();
  await page.getByLabel(t.accountSettings.currentPassword).fill("not-my-password");
  await page.getByLabel(t.signIn.newPassword).fill(NEW_PASSWORD);
  await button(t.accountSettings.delete).click();
  await button(t.accountSettings.turnOn).click();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await button(t.signIn.savePassword).click();
  await expect(page.getByText(t.accountSettings.wrongPassword)).toBeVisible();
  await page.getByLabel(t.accountSettings.currentPassword).fill(PASSWORD);
  await button(t.signIn.savePassword).click();
  await expect(page.getByRole("status").getByText(t.accountSettings.passwordSaved)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: t.accountSettings.export }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^jobdash-export-\d{4}-\d\d-\d\d\.zip$/);
  const zip = await readFile(await download.path());
  expect(zip.subarray(0, 2).toString()).toBe("PK");

  await page.getByLabel(t.accountSettings.typeEmail).fill("grace@example.com");
  await button(t.accountSettings.deleteConfirm).click();
  await expect(page.getByText(t.errors.wrong_email)).toBeVisible();
  await page.getByLabel(t.accountSettings.typeEmail).fill(email);
  await button(t.accountSettings.deleteConfirm).click();
  await expect(page.getByText(t.signIn.deleted)).toBeVisible();
  await expectAccessible(page);
  expect(await app.DB.prepare("SELECT count(*) AS n FROM user").first("n")).toBe(0);
  await app.DB.exec("DELETE FROM rate_limit");
  await signIn(NEW_PASSWORD);
  await expect(page.getByText(t.signIn.wrongPassword)).toBeVisible();
  await page.goto("/api/account/export");
  await expect(page, "nothing left to download").toHaveURL("/sign-in");
});

test("a member turns two-factor authentication on and off", async ({ page, app, messages: t }) => {
  const email = "ada@example.com";
  await addUser(app, await hashPassword(PASSWORD), email, "member");
  await page.goto("/sign-in");
  await page.getByLabel(t.signIn.email).fill(email);
  await page.getByLabel(t.signIn.password).fill(PASSWORD);
  await page.getByRole("button", { name: t.signIn.signIn }).click();
  await expect(page).toHaveURL(/\/jobs\?scope=/);
  await page.goto("/account");
  await page.getByRole("button", { name: t.accountSettings.turnOn }).click();
  await page.getByLabel(t.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: t.signIn.continue, exact: true }).click();
  const key = await page.getByRole("link", { name: t.signIn.openApp }).getAttribute("href");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.getByLabel(t.signIn.codesSaved).check();
  await page.getByLabel(t.signIn.code).fill(totp(key ?? ""));
  await page.getByRole("button", { name: t.signIn.finish }).click();
  await expect(page.getByText(t.accountSettings.twoFactorOn)).toBeVisible();
  await page.getByRole("button", { name: t.accountSettings.turnOff }).click();
  await page.getByLabel(t.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: t.accountSettings.turnOff }).click();
  await expect(page.getByText(t.accountSettings.twoFactorOff)).toBeVisible();
});

test("the owner's account can't be deleted, nor its 2FA turned off", async ({
  page,
  messages: t,
  signInAs,
}) => {
  await signInAs("admin");
  await page.goto("/account?error=email_does_not_match");
  await expect(page.getByText(t.accountSettings.deleteOwner)).toBeVisible();
  for (const name of [
    t.accountSettings.delete,
    t.accountSettings.turnOff,
    t.accountSettings.linkGitHub,
  ])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
});
