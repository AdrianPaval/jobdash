import type { Locator, Page } from "@playwright/test";
import { expectAccessible, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";
import { messages as allMessages } from "../messages";

const { en, it } = allMessages;

const PAGES = ["/jobs", "/apply-next", "/cvs", "/account", "/more"];
const GROUND = { light: "rgb(238, 242, 247)", dark: "rgb(14, 21, 38)" };

const pageColor = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

/** The focus ring has to stand out from what is behind it: WCAG asks for 3:1. */
const ringContrast = (focused: Locator) =>
  focused.evaluate((element) => {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) throw new Error("No canvas");
    /** The colour as the screen shows it, whatever syntax the browser reports it in. */
    const luminance = (color: string) => {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = [...context.getImageData(0, 0, 1, 1).data].map((byte) => {
        const part = byte / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(element);
    if (style.outlineStyle === "none") return 1;
    let behind = element.parentElement;
    while (behind && getComputedStyle(behind).backgroundColor === "rgba(0, 0, 0, 0)")
      behind = behind.parentElement;
    const [dark = 0, light = 0] = [
      luminance(style.outlineColor),
      luminance(getComputedStyle(behind ?? document.body).backgroundColor),
    ].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  });

test("the language choice survives a reload, and the page says which language it is in", async ({
  page,
  signInAs,
  locale,
}) => {
  const isItalian = locale === "it-IT";
  const [first, second] = isItalian ? [it, en] : [en, it];
  await signInAs("user");
  await page.goto("/jobs");
  const html = page.locator("html");
  await expect(html, "the browser's language").toHaveAttribute("lang", isItalian ? "it" : "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(first.shell.search);

  await page.goto("/account");
  await page.getByRole("radio", { name: isItalian ? "EN" : "IT" }).click();
  await expect(page.getByRole("heading", { name: second.account.display })).toBeVisible();
  for (const path of ["/jobs", "/cvs"]) {
    await page.goto(path);
    await expect(html, `${path} after a new load`).toHaveAttribute("lang", isItalian ? "en" : "it");
  }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(second.shell.cvs);
});

test("the language can be changed on the sign-in page, without losing what was typed", async ({
  page,
  locale,
  messages,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel(messages.signIn.email).fill("someone@example.com");
  await page.getByRole("radio", { name: locale === "it-IT" ? "EN" : "IT" }).click();
  const other = locale === "it-IT" ? en : it;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.signIn.signIn);
  await expect(page.getByLabel(other.signIn.email)).toHaveValue("someone@example.com");
});

test("the theme follows the browser until one is chosen, and the choice survives a reload", async ({
  page,
  signInAs,
  messages,
}) => {
  await signInAs("user");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/jobs");
  expect(await pageColor(page)).toBe(GROUND.light);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await pageColor(page)).toBe(GROUND.dark);

  await page.goto("/account");
  await page.getByRole("radio", { name: messages.shell.light }).click();
  await expect.poll(() => pageColor(page)).toBe(GROUND.light);
  await expect(
    page.getByRole("radio", { name: messages.shell.light }),
    "the choice stands out",
  ).toHaveCSS("background-color", "rgb(230, 237, 250)");
  await page.reload();
  expect(await pageColor(page), "after a reload").toBe(GROUND.light);

  await page.getByRole("radio", { name: messages.shell.system }).click();
  await expect.poll(() => pageColor(page)).toBe(GROUND.dark);
});

test("every page of the shell passes axe in both themes, and nothing is cut off at any width", async ({
  page,
  signInAs,
}) => {
  test.slow();
  await signInAs("user");
  for (const path of PAGES) {
    await page.goto(path);
    await expectNothingCutOff(page);
    for (const width of [1366, 820, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expectAccessible(page);
    }
  }
});

for (const [layout, width] of [
  ["rail", 1366],
  ["icon rail", 820],
  ["tab bar", 390],
] as const) {
  test(`the ${layout} works by keyboard, with a skip link and a visible focus`, async ({
    page,
    signInAs,
    messages: { shell },
  }) => {
    await signInAs("user");
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/jobs");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: shell.skipToContent })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();

    const nav = page.getByRole("navigation", { name: shell.mainNavigation });
    const link = nav.getByRole("link", { name: shell.applyNext, exact: true });
    await expect(nav.getByRole("link", { name: shell.search, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.reload();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (let presses = 0; presses < 12; presses++) {
        await page.keyboard.press("Tab");
        if (await link.evaluate((element) => element === document.activeElement)) break;
      }
      await expect(link).toBeFocused();
      expect(await ringContrast(link), `focus ring, ${colorScheme}`).toBeGreaterThanOrEqual(3);
      await page.keyboard.press("Shift+Tab");
    }
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/apply-next");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(shell.applyNext);
    await expect(link).toHaveAttribute("aria-current", "page");
  });
}

test("pages that aren't built yet are visible, marked and not links to anywhere", async ({
  page,
  signInAs,
  messages: { shell },
}) => {
  await signInAs("user");
  for (const [path, width] of [
    ["/jobs", 1366],
    ["/jobs", 820],
    ["/more", 390],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    for (const name of [shell.applications, shell.insights]) {
      const item = page.getByRole("link", { name: `${name} ${shell.later}`, exact: true });
      await expect(item).toBeVisible();
      await expect(item).toBeDisabled();
      await expect(item).not.toHaveAttribute("href");
      if (width !== 820) continue;
      await item.focus();
      await expect(page.getByRole("tooltip"), "its name, by keyboard").toHaveText(
        `${name} · ${shell.later}`,
      );
    }
  }
});

test("the build loads its fonts itself, and signing out works from the shell", async ({
  page,
  signInAs,
  app,
  messages: { shell },
}) => {
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    const { origin, protocol } = new URL(request.url());
    if (protocol !== "data:" && origin !== app.url) elsewhere.push(request.url());
  });
  await signInAs("user");
  await page.goto("/jobs");
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(({ status }) => status === "loaded").length;
  });
  expect(loaded).toBeGreaterThan(0);
  await page.getByRole("button", { name: shell.signOut }).click();
  await expect(page).toHaveURL("/sign-in");
  expect(elsewhere, "requests to another address").toEqual([]);
});
