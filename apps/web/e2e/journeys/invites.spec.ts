import type { Browser, Page } from "@playwright/test";
import { network } from "../../../../testing/no-internet";
import { fakeGitHub } from "../../src/server/auth/testing/fake-github";
import { expectAccessible, expectBigTargets, expectNothingCutOff, watchCsp } from "../checks";
import { expect, test } from "../fixtures";
import { messages as texts, type Messages } from "../messages";

const PASSWORD = "correct-horse-battery";

type Choice = { role?: "user" | "member"; lang?: "en" | "it" };

/** Issues an invite on the owner's page and reads its link, which is there only now. */
async function issueInvite(page: Page, t: Messages, { role = "user", lang = "en" }: Choice = {}) {
  await page.goto("/admin/invites");
  await page.getByRole("combobox", { name: t.invites.role }).selectOption(role);
  await page.getByRole("combobox", { name: t.invites.language }).selectOption(lang);
  await page.getByRole("button", { name: t.invites.create }).click();
  await expect(page.getByRole("heading", { name: t.invites.ready })).toBeFocused();
  const link = (await page.locator("code").first().textContent()) ?? "";
  const code = link.split("#")[1] ?? "";
  expect(code).toMatch(/^([0-9A-Z]{5}-){3}[0-9A-Z]{5}$/);
  return { link, code };
}

/** A private window: another person, with nothing of the owner's. */
async function openWindow(browser: Browser, baseURL: string | undefined, locale: string) {
  const context = await browser.newContext({ locale, ...(baseURL && { baseURL }) });
  const violations = await watchCsp(context);
  const page = await context.newPage();
  const addresses: string[] = [];
  page.on("request", (request) => {
    addresses.push(request.url(), request.headers().referer ?? "");
  });
  return { page, context, violations, addresses };
}

async function join(page: Page, t: Messages, email: string) {
  await page.getByLabel(t.signIn.email).fill(email);
  await page.getByLabel(t.signIn.password, { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: t.signIn.createAccount }).click();
  await expect(page).toHaveURL(/\/jobs\?scope=/);
}

test.beforeEach(async ({ app }) => {
  // They share a database and an address with the journeys before them.
  await app.DB.exec("DELETE FROM user; DELETE FROM rate_limit; DELETE FROM invite_check;");
});

test("the owner invites someone, who joins in the invite's language and shows up in the list", async ({
  page,
  browser,
  baseURL,
  app,
  messages: t,
  signInAs,
}) => {
  test.slow(); // it checks every page on the way, in both themes and at every width
  await signInAs("admin");
  // The other language than the browser's, so that only the invite can have chosen it.
  const lang = t === texts.en ? "it" : "en";
  const theirs = texts[lang];
  const { link, code } = await issueInvite(page, t, { role: "member", lang });
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await page.reload();
  await expect(
    page.locator("main").getByText(t.invites.status.active, { exact: true }),
  ).toBeVisible();
  expect(await page.content(), "the code is shown once").not.toContain(code);

  const visitor = await openWindow(browser, baseURL, t === texts.en ? "en-GB" : "it-IT");
  await visitor.page.goto(link);
  await expect(visitor.page).toHaveURL("/sign-up");
  await expect(
    visitor.page.getByRole("heading", { name: theirs.signIn.signUpTitle }),
  ).toBeVisible();
  await expectAccessible(visitor.page);
  await expectNothingCutOff(visitor.page);
  const email = "ada@example.com";
  await join(visitor.page, theirs, email);
  await visitor.page.goBack();
  expect(visitor.addresses.join("\n"), "the code stays out of every address").not.toContain(code);
  await visitor.page.goto(link);
  await expect(visitor.page.getByText(theirs.signIn.alreadySignedIn)).toBeVisible();
  await expect(visitor.page, "the code left the address bar").toHaveURL("/invite");

  await page.goto("/admin/users");
  const entry = page.locator("main").getByRole("listitem").filter({ hasText: email });
  await expect(entry).toContainText(t.admin.role.member);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await entry.getByRole("link").click();
  await expect(
    page.locator("main").getByText(t.invites.status.used_up, { exact: true }),
  ).toBeVisible();

  await page.goto("/admin/users");
  await entry.getByRole("button", { name: t.users.ban, exact: true }).click();
  await expect(entry.getByText(t.users.isBanned)).toBeVisible();
  await visitor.page.goto("/jobs");
  await expect(visitor.page, "the ban signed them out").toHaveURL("/sign-in");

  // Deleting needs a recent sign-in.
  const remove = async () => {
    await entry.getByRole("button", { name: t.users.delete }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("button", { name: t.users.cancel })).toBeFocused();
    await expectAccessible(page);
    await dialog.getByRole("button", { name: t.users.delete }).click();
  };
  await app.DB.exec("UPDATE session SET created_at = created_at - 960000");
  await remove();
  await expect(entry.getByText(t.errors.sign_in_again)).toBeVisible();
  await app.DB.exec("UPDATE session SET created_at = created_at + 960000");
  await remove();
  await expect(page.getByText(t.users.none)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.admin.users })).toBeFocused();
  expect(visitor.violations).toEqual([]);
  await visitor.context.close();
});

test("a code can be typed in, and one that doesn't work says nothing more", async ({
  page,
  browser,
  baseURL,
  messages: t,
  signInAs,
  locale,
}) => {
  await signInAs("admin");
  const { link, code } = await issueInvite(page, t, { lang: t === texts.it ? "it" : "en" });
  const visitor = await openWindow(browser, baseURL, locale ?? "en-GB");
  await visitor.page.goto("/sign-up");
  await expect(visitor.page, "nobody signs up without a code").toHaveURL("/invite");
  await expectAccessible(visitor.page);
  await expectNothingCutOff(visitor.page);
  const enter = async (typed: string) => {
    await visitor.page.getByLabel(t.signIn.inviteCode).fill(typed);
    await visitor.page.getByRole("button", { name: t.signIn.continue }).click();
  };
  await enter("00000-00000-00000-00000");
  await expect(visitor.page.locator("main").getByRole("alert")).toHaveText(t.signIn.invalidInvite);
  await enter(code.toLowerCase().replaceAll("-", " "));
  await expect(visitor.page).toHaveURL("/sign-up");
  await join(visitor.page, t, "grace@example.com");

  const late = await openWindow(browser, baseURL, locale ?? "en-GB");
  await late.page.goto(link);
  await expect(late.page.getByRole("status")).toHaveText(t.signIn.invalidInvite);
  await expect(late.page, "the code left the address bar").toHaveURL("/invite");
  // Where GitHub's way back leads when the time to sign up ran out.
  await late.page.goto("/sign-up?error=INVITE_REQUIRED");
  await expect(late.page.getByRole("status")).toHaveText(t.signIn.invalidInvite);
  expect([...visitor.violations, ...late.violations]).toEqual([]);
  await visitor.context.close();
  await late.context.close();
});

test("someone joins with GitHub, and comes back the same way", async ({
  page,
  browser,
  baseURL,
  messages: t,
  signInAs,
  locale,
}) => {
  await signInAs("admin");
  const { link } = await issueInvite(page, t, { lang: t === texts.it ? "it" : "en" });
  const visitor = await openWindow(browser, baseURL, locale ?? "en-GB");
  // GitHub's own page, where the visitor says yes.
  await visitor.context.route("https://github.com/login/oauth/authorize?*", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const back = new URL(asked.get("redirect_uri") ?? "");
    back.searchParams.set("code", "journey");
    back.searchParams.set("state", asked.get("state") ?? "");
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
  const withGitHub = visitor.page.getByRole("button", { name: t.signIn.gitHub });
  network.use(...fakeGitHub("octo@example.com"));
  try {
    await visitor.page.goto("/sign-in");
    await expectAccessible(visitor.page);
    await withGitHub.click();
    await expect(visitor.page.locator("main").getByRole("alert")).toHaveText(t.signIn.noAccount);
    await visitor.page.goto(link);
    await expect(visitor.page).toHaveURL("/sign-up");
    await withGitHub.click();
    await expect(visitor.page).toHaveURL(/\/jobs\?scope=/);

    await visitor.context.clearCookies();
    await visitor.page.goto("/sign-in");
    await withGitHub.click();
    await expect(visitor.page).toHaveURL(/\/jobs\?scope=/);
  } finally {
    network.resetHandlers();
  }
  await page.goto("/admin/users");
  await expect(page.getByText("octo@example.com")).toBeVisible();
  expect(visitor.violations).toEqual([]);
  await visitor.context.close();
});

test("a reset link lets someone choose a new password, once", async ({
  page,
  browser,
  baseURL,
  messages: t,
  signInAs,
  locale,
}) => {
  await signInAs("admin");
  const { link } = await issueInvite(page, t, { lang: t === texts.it ? "it" : "en" });
  const visitor = await openWindow(browser, baseURL, locale ?? "en-GB");
  await visitor.page.goto(link);
  await expect(visitor.page).toHaveURL("/sign-up");
  await join(visitor.page, t, "linus@example.com");

  await page.goto("/admin/users");
  await page.getByRole("button", { name: t.users.resetLink }).click();
  const resetLink = (await page.locator("code").textContent()) ?? "";
  await expectAccessible(page);
  await expectNothingCutOff(page);
  const choose = async (password: string) => {
    await visitor.page.goto(resetLink);
    await expect(visitor.page).toHaveURL("/reset-password");
    await visitor.page.getByLabel(t.signIn.newPassword).fill(password);
    await visitor.page.getByRole("button", { name: t.signIn.savePassword }).click();
  };
  await choose("another-horse-battery");
  await expect(visitor.page.getByText(t.signIn.resetDone)).toBeVisible();
  await visitor.page.goto("/jobs");
  await expect(visitor.page, "signed out everywhere").toHaveURL("/sign-in");
  await choose("a-third-horse-battery");
  await expect(visitor.page.locator("main").getByRole("alert")).toHaveText(t.signIn.badLink);
  await expectAccessible(visitor.page);
  await expectNothingCutOff(visitor.page);

  await visitor.page.goto("/sign-in");
  await visitor.page.getByLabel(t.signIn.email).fill("linus@example.com");
  await visitor.page.getByLabel(t.signIn.password).fill("another-horse-battery");
  await visitor.page.getByRole("button", { name: t.signIn.signIn, exact: true }).click();
  await expect(visitor.page).toHaveURL(/\/jobs\?scope=/);
  expect(visitor.violations).toEqual([]);
  await visitor.context.close();
});
