import { expect, test } from "../fixtures";

for (const role of ["user", "member", "admin"] as const) {
  test(`the test-only route signs in as ${role}`, async ({ page, signInAs, messages }) => {
    await signInAs(role);
    await page.goto("/jobs");
    await expect(page.getByRole("heading", { name: messages.shell.search })).toBeVisible();
  });
}

test("a run started from web completes in the ingest Worker", async ({ request }) => {
  const started = await request.post("/api/ingest");
  const { id } = (await started.json()) as { id: string };
  await expect
    .poll(async () => (await request.get(`/api/ingest?id=${id}`)).json())
    .toMatchObject({ status: "complete", output: { environment: "local" } });
});

test("a Content Security Policy violation fails a journey", async ({ page, violations }) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<img src="https://blocked.example/x.png">');
  });
  await expect.poll(() => violations).toEqual(["img-src blocked https://blocked.example/x.png"]);
  test.fail(); // from here on, only the check at the end of every journey can fail
});
