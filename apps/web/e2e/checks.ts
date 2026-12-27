import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";

const WCAG_2_2_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Runs axe on the page as it is now, in the light and the dark theme. */
export async function expectAccessible(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_2_2_AA).analyze();
    const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(" ")}`);
    expect(found, `axe, ${colorScheme} theme`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });
}

/** DESIGN.md's five layouts, from a wide screen down to a phone, and the narrowest phone. */
const WIDTHS = [1680, 1366, 1100, 820, 390, 320];

/** Fails when something is wider than its box in any layout: clipped text, or a page that scrolls sideways. */
export async function expectNothingCutOff(page: Page) {
  const before = page.viewportSize();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const cutOff = await page.evaluate(() =>
      [document.documentElement, ...document.body.querySelectorAll("*")]
        .filter((element) => {
          // An inline element has no width of its own.
          if (element.clientWidth === 0) return false;
          if (element.scrollWidth <= element.clientWidth + 1) return false;
          const { clip, clipPath } = getComputedStyle(element);
          const isForScreenReaders = clip !== "auto" || clipPath !== "none";
          return !isForScreenReaders;
        })
        .map((element) => element.outerHTML.slice(0, 200)),
    );
    expect(cutOff, `cut off at ${width}px`).toEqual([]);
  }
  if (before) await page.setViewportSize(before);
}

/** Lists everything the Content Security Policy blocks in this browser, from the first byte on. */
export async function watchCsp(context: BrowserContext) {
  const violations: string[] = [];
  await context.exposeBinding("reportCspViolation", (_source, violation: string) => {
    violations.push(violation);
  });
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", ({ effectiveDirective, blockedURI }) => {
      const { reportCspViolation } = window as unknown as {
        reportCspViolation: (violation: string) => void;
      };
      reportCspViolation(`${effectiveDirective} blocked ${blockedURI}`);
    });
  });
  return violations;
}
