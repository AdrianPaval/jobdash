import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";

test("the owner switches AI on, sees what a call costs, and a limit stops the next one", async ({
  page,
  app,
  signInAs,
  messages: { account, ai },
}) => {
  await app.DB.exec("DELETE FROM ai_usage");
  await app.DB.exec("DELETE FROM app_setting WHERE key LIKE 'ai_%'");
  /** One call on a made-up model: 15 cents. */
  const call = async (): Promise<unknown> => (await page.request.post("/api/test/ai")).json();
  await signInAs("admin");
  await page.goto("/account");
  await page.getByRole("link", { name: account.ai.open }).click();
  await expect(page).toHaveURL("/admin/ai");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ai.title);

  const toggle = page.getByRole("switch", { name: ai.ai });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(await call()).toEqual({ ok: false, error: { code: "ai_off" } });
  await toggle.press("Enter");
  await expect(page.getByText(ai.isOn)).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  expect(await call()).toEqual({ ok: true, value: { skills: ["React"] } });
  await page.reload();
  await expect(page.getByText(/0[.,]15/)).toBeVisible();

  await page.getByLabel(ai.globalMonth).fill("0.15");
  await page.getByRole("button", { name: ai.save }).click();
  await expect(page.getByText(ai.saved)).toBeVisible();
  expect(await call()).toEqual({ ok: false, error: { code: "global_cap" } });
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await toggle.press("Enter");
  await expect(page.getByText(ai.isOff)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  await expectNothingCutOff(page);
});

test("switching AI on and changing limits need a recent sign-in, and switching it off doesn't", async ({
  page,
  app,
  signInAs,
  messages: { ai, errors },
}) => {
  await signInAs("admin");
  await app.DB.exec("INSERT OR REPLACE INTO app_setting VALUES ('ai_switch', 'true', 0)");
  await app.DB.exec(
    "UPDATE session SET created_at = created_at - 3600000 WHERE user_id IN (SELECT id FROM user WHERE role = 'admin')",
  );
  await page.goto("/admin/ai");
  const toggle = page.getByRole("switch", { name: ai.ai });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(page.getByText(errors.sign_in_again)).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: ai.save }).click();
  await expect(page.getByText(errors.sign_in_again)).toHaveCount(2);
});
