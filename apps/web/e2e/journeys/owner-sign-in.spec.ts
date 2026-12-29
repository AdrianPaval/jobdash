import { qrPixels, readQrCode } from "../../src/features/sign-in/testing/read-qr-code";
import { totp } from "../../src/server/auth/testing/accounts";
import { expectAccessible, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";

test("the owner sets up two-factor authentication, then signs in with a code", async ({
  page,
  context,
  owner,
  messages,
}) => {
  test.slow(); // it checks every sign-in page on the way, in both themes and at every width
  const enterPassword = async (password: string) => {
    await page.getByLabel(messages.signIn.email).fill(owner.email);
    await page.getByLabel(messages.signIn.password).fill(password);
    await page.getByRole("button", { name: messages.signIn.signIn }).click();
  };

  const requests: string[] = [];
  page.on("request", (request) => {
    requests.push(`${request.url()} ${request.postData() ?? ""}`);
  });
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));

  await page.goto("/jobs");
  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { name: messages.signIn.signIn })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await enterPassword("not-the-password");
  await expect(page.getByText(messages.signIn.wrongPassword)).toBeVisible();

  // The password alone leads only to the set-up.
  await enterPassword(owner.password);
  await expect(page.getByRole("heading", { name: messages.signIn.setUpTitle })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.getByLabel(messages.signIn.password).fill(owner.password);
  await page.getByRole("button", { name: messages.signIn.continue, exact: true }).click();
  const key = await page.getByRole("link", { name: messages.signIn.openApp }).getAttribute("href");
  const qrCode = page.getByRole("img", { name: messages.signIn.qrCode });
  expect(readQrCode(await qrCode.evaluate(qrPixels)), "the QR code").toBe(key);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.getByLabel(messages.signIn.codesSaved).check();
  await page.getByLabel(messages.signIn.code).fill(totp(key ?? ""));
  await page.getByRole("button", { name: messages.signIn.finish }).click();
  await expect(page).toHaveURL(/\/jobs\?scope=/);
  const secret = new URL(key ?? "").searchParams.get("secret") ?? "";
  expect(secret).not.toBe("");
  expect([...requests, ...logs].join("\n"), "the secret stays on the page").not.toContain(secret);
  await expect(page.getByRole("heading", { name: messages.shell.search })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await page.getByRole("button", { name: messages.shell.signOut }).click();
  await expect(page).toHaveURL("/sign-in");
  await enterPassword(owner.password);
  await expect(page.getByText(messages.signIn.codeHelp)).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  // In a second tab, because a fourth password would meet the sign-in limit.
  const secondTab = await context.newPage();
  await secondTab.goto("/jobs");
  await expect(secondTab, "the password alone opens nothing").toHaveURL("/sign-in");
  await secondTab.close();
  await page.getByLabel(messages.signIn.code).fill(totp(key ?? ""));
  await page.getByRole("button", { name: messages.signIn.continue, exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\?scope=/);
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
  const button = page.getByRole("button", { name: messages.signIn.signIn });
  await expect(button).toBeDisabled();
  release();
  await expect(button).toBeEnabled();
});
