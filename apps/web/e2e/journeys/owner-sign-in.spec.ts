import { totp } from "../../src/server/auth/testing/accounts";
import { expectAccessible } from "../checks";
import { expect, test } from "../fixtures";

test("the owner sets up two-factor authentication, then signs in with a code", async ({
  page,
  context,
  owner,
  messages,
}) => {
  const enterPassword = async (password: string) => {
    await page.getByLabel(messages.email).fill(owner.email);
    await page.getByLabel(messages.password).fill(password);
    await page.getByRole("button", { name: messages.signIn }).click();
  };

  await page.goto("/jobs");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { name: messages.signIn })).toBeVisible();
  await expectAccessible(page);

  await enterPassword("not-the-password");
  await expect(page.getByText(messages.wrongPassword)).toBeVisible();

  // The password alone leads only to the set-up.
  await enterPassword(owner.password);
  await expect(page.getByRole("heading", { name: messages.setUpTitle })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel(messages.password).fill(owner.password);
  await page.getByRole("button", { name: messages.continue }).click();
  const key = await page.getByRole("link", { name: messages.openApp }).getAttribute("href");
  await expectAccessible(page);
  await page.getByLabel(messages.codesSaved).check();
  await page.getByLabel(messages.code).fill(totp(key ?? ""));
  await page.getByRole("button", { name: messages.finish }).click();
  await expect(page).toHaveURL("/jobs");
  await expect(page.getByText(messages.signedInAs)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: messages.signOut }).click();
  await expect(page).toHaveURL("/sign-in");
  await enterPassword(owner.password);
  await expect(page.getByText(messages.codeHelp)).toBeVisible();
  await expectAccessible(page);
  // In a second tab, because a fourth password would meet the sign-in limit.
  const secondTab = await context.newPage();
  await secondTab.goto("/jobs");
  await expect(secondTab, "the password alone opens nothing").toHaveURL("/sign-in");
  await secondTab.close();
  await page.getByLabel(messages.code).fill(totp(key ?? ""));
  await page.getByRole("button", { name: messages.continue }).click();
  await expect(page).toHaveURL("/jobs");
});

test("the form can't be sent before its script runs, which would lose what was typed", async ({
  page,
  messages,
}) => {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await released;
    await route.continue();
  });
  await page.goto("/sign-in", { waitUntil: "commit" });
  const button = page.getByRole("button", { name: messages.signIn });
  await expect(button).toBeDisabled();
  release();
  await expect(button).toBeEnabled();
});
