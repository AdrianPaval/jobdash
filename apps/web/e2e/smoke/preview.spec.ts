import { expect, test as base } from "@playwright/test";
import { signInMessages } from "../../src/features/sign-in/messages";
import { expectAccessible, watchCsp } from "../checks";

/** Read-only checks in a real browser against a deployed Preview, behind Cloudflare Access. */
const test = base.extend<{ behindAccess: undefined }>({
  behindAccess: [
    async ({ context, baseURL }, use) => {
      const { CF_ACCESS_CLIENT_ID: id = "", CF_ACCESS_CLIENT_SECRET: secret = "" } = process.env;
      const origin = new URL(baseURL ?? "").origin;
      await context.route("**/*", async (route) => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin) return route.abort();
        // Fetched here and not continued with extra headers: those would follow a redirect to the
        // login page, on another address.
        const response = await route.fetch({
          headers: {
            ...request.headers(),
            "CF-Access-Client-Id": id,
            "CF-Access-Client-Secret": secret,
          },
          maxRedirects: 0,
        });
        return route.fulfill({ response });
      });
      const violations = await watchCsp(context);
      await use(undefined);
      expect(violations, "blocked by the Content Security Policy").toEqual([]);
    },
    { auto: true },
  ],
});

for (const [language, locale] of [
  ["en", "en-GB"],
  ["it", "it-IT"],
] as const) {
  test.describe(language, () => {
    test.use({ locale });

    test("a visitor to the jobs page is asked to sign in", async ({ page }) => {
      const messages = signInMessages[language];
      await page.goto("/jobs");
      await expect(page).toHaveURL("/sign-in");
      await expect(page.getByRole("heading", { name: messages.signIn })).toBeVisible();
      await expectAccessible(page);
    });

    test("a wrong password is refused", async ({ page }) => {
      const messages = signInMessages[language];
      await page.goto("/sign-in");
      await page.getByLabel(messages.email).fill("nobody@example.com");
      await page.getByLabel(messages.password).fill("not-a-password");
      await page.getByRole("button", { name: messages.signIn }).click();
      await expect(page.getByRole("alert")).toHaveText(messages.wrongPassword);
    });
  });
}
