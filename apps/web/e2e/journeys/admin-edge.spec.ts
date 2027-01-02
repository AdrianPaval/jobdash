import type { Page } from "@playwright/test";
import { expectAccessible, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";

/** What a visitor can see of an answer: its status, its title and its text. */
const look = async (page: Page, path: string) => {
  const response = await page.goto(path);
  return {
    status: response?.status(),
    title: await page.title(),
    text: await page.locator("body").innerText(),
  };
};

for (const role of ["user", "member", undefined] as const) {
  test(`${role ?? "a signed-out visitor"} sees the same page at the owner's addresses as at an address that doesn't exist`, async ({
    page,
    signInAs,
    messages,
  }) => {
    if (role) await signInAs(role);
    const missing = await look(page, "/no-such-page");
    expect(missing.status).toBe(404);
    expect(missing.text).toContain(messages.notFound.title);
    await expectAccessible(page);
    await expectNothingCutOff(page);
    for (const [path, text] of [
      ["/admin", messages.ingest.about],
      ["/admin/invites", messages.invites.about],
      ["/admin/users", messages.users.about],
      ["/admin/ai", messages.ai.about],
    ] as const) {
      expect(await look(page, path)).toEqual(missing);
      // Nor does the page's own text travel along unseen.
      expect(await page.content()).not.toContain(text);
    }
  });
}

test("the owner sees it", async ({ page, signInAs, messages }) => {
  await signInAs("admin");
  const { status, text } = await look(page, "/admin");
  expect(status).toBe(200);
  expect(text).toContain(messages.ingest.about);
  await expectAccessible(page);
  await expectNothingCutOff(page);
});

test("the owner who hasn't set up the second factor is sent to do that", async ({
  page,
  owner,
  messages,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel(messages.signIn.email).fill(owner.email);
  await page.getByLabel(messages.signIn.password).fill(owner.password);
  await page.getByRole("button", { name: messages.signIn.signIn }).click();
  await expect(page.getByRole("heading", { name: messages.signIn.setUpTitle })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL("/sign-in");
});
