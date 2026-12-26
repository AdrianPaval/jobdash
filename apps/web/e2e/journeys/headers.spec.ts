import { expectAccessible } from "../checks";
import { expect, test } from "../fixtures";

// ADR 0015, written out by hand.
const EXPECTED = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  "x-robots-tag": "noindex",
};

test("every page carries the security headers", async ({ page }) => {
  for (const path of ["/", "/sign-in"]) {
    const response = await page.goto(path);
    expect(response?.headers(), path).toMatchObject(EXPECTED);
    await expectAccessible(page);
  }
});
