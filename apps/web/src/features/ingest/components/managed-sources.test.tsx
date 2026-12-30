import type { ManagedSource } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { ManagedSourceList } from "./managed-sources";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({ purgeSource: vi.fn(), switchSource: vi.fn() }));
vi.mock("../actions", () => server);

const makeSource = (values: Partial<ManagedSource>): ManagedSource => ({
  key: "jobicy",
  name: "Jobicy",
  isOn: true,
  needsPermission: false,
  isRemoved: false,
  isStored: true,
  isPurging: false,
  openJobs: 878,
  requests: { used: 20, perDay: 200 },
  runs: [],
  ...values,
});
const adzuna = makeSource({
  key: "adzuna",
  name: "Adzuna",
  isOn: false,
  needsPermission: true,
  isStored: false,
});

function show(feeds: ManagedSource[], boards: ManagedSource[] = [], locale: "en" | "it" = "en") {
  const { errors, ingest, runs } = locale === "it" ? it : en;
  const ats = boards.length > 0 ? [{ key: "ashby", name: "Ashby", boards }] : [];
  return render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={{ errors, ingest, runs }}>
      <main>
        <ManagedSourceList sources={{ feeds, ats }} />
      </main>
    </NextIntlClientProvider>,
  );
}
const toggleOf = (name: string) => page.getByRole("switch", { name: `Read every day: ${name}` });

beforeEach(() => {
  vi.clearAllMocks();
  server.switchSource.mockResolvedValue({ ok: true });
  server.purgeSource.mockResolvedValue({ ok: true });
});

test.each([
  ["en", "878 open jobs · 20 of 200 requests today"],
  ["it", "878 annunci aperti · 20 di 200 richieste oggi"],
] as const)("a source says how it is doing in %s", async (locale, state) => {
  const { container } = await show([makeSource({}), adzuna], [], locale);
  expect(container.textContent).toContain(state);
  expect((await axe.run(container)).violations).toEqual([]);
});

test("the switch asks for the other state, and says what came of it", async () => {
  await show([makeSource({ isOn: false })]);
  await toggleOf("Jobicy").click();
  expect(server.switchSource).toHaveBeenCalledExactlyOnceWith({ key: "jobicy", isOn: true });
  await expect.element(page.getByRole("status")).toHaveTextContent("On. The next run reads it.");
  expect(router.refresh).toHaveBeenCalledOnce();

  server.switchSource.mockResolvedValue({ ok: false, message: "errors.needs_permission" });
  await toggleOf("Jobicy").click();
  await expect.element(page.getByRole("status")).toHaveTextContent(en.errors.needs_permission);
  expect(router.refresh, "nothing has changed").toHaveBeenCalledOnce();
});

test("a source without its permission can't be pressed, and says why", async () => {
  await show([makeSource({}), adzuna]);
  await expect.element(toggleOf("Adzuna")).toBeDisabled();
  await expect
    .element(toggleOf("Adzuna"))
    .toHaveAccessibleDescription(expect.stringContaining("written permission"));
});

test("a company that was taken off the list has no switch", async () => {
  await show(
    [],
    [
      makeSource({ key: "ashby:velaria", name: "Velaria", isRemoved: true }),
      makeSource({ key: "ashby:fiordo", name: "Fiordo", isOn: false }),
    ],
  );
  await page.getByText("Velaria").click();
  await page.getByText("Fiordo").click();
  await expect.element(toggleOf("Fiordo")).toBeVisible();
  await expect.element(toggleOf("Velaria")).not.toBeInTheDocument();
});

test.each([
  ["en", "Purge Jobicy", "Type “Jobicy” to confirm", "Delete its jobs"],
  ["it", "Elimina i dati di Jobicy", "Scrivi “Jobicy” per confermare", "Elimina i suoi annunci"],
] as const)("a purge asks for the name first, in %s", async (locale, open, label, confirm) => {
  const texts = locale === "it" ? it : en;
  const { container } = await show([makeSource({})], [], locale);
  await page.getByRole("button", { name: open }).click();
  await expect.element(page.getByLabelText(label)).toHaveFocus();
  expect(container.textContent).toContain(texts.applyNext.external);
  expect((await axe.run(container)).violations).toEqual([]);
  await page.getByRole("button", { name: confirm }).click();
  expect(server.purgeSource, "the field is empty").not.toHaveBeenCalled();

  server.purgeSource.mockResolvedValueOnce({ ok: false, message: "errors.wrong_name" });
  await page.getByLabelText(label).fill("Remote OK");
  await page.getByRole("button", { name: confirm }).click();
  await expect.element(page.getByRole("alert")).toHaveTextContent(texts.errors.wrong_name);
  expect(router.refresh).not.toHaveBeenCalled();

  await page.getByLabelText(label).fill("Jobicy");
  await page.getByRole("button", { name: confirm }).click();
  expect(server.purgeSource).toHaveBeenLastCalledWith({ key: "jobicy", name: "Jobicy" });
  await expect.element(page.getByText(texts.ingest.purgeStarted)).toHaveFocus();
  expect(router.refresh).toHaveBeenCalledOnce();
});

test("a source that is being purged has a locked switch that says why, and no second purge", async () => {
  const purging = makeSource({ isOn: false, isPurging: true });
  const { container } = await show(
    [purging],
    [{ ...purging, key: "ashby:fiordo", name: "Fiordo" }],
  );
  await expect.element(toggleOf("Jobicy")).toBeDisabled();
  await expect.element(toggleOf("Jobicy")).toHaveAccessibleDescription(en.ingest.purging);
  await expect.element(page.getByRole("button", { name: "Purge Jobicy" })).not.toBeInTheDocument();
  expect(container.textContent).toContain("Fiordo · being purged");
  expect((await axe.run(container)).violations).toEqual([]);
});

test("a source that waits for permission can be purged only if we have read it", async () => {
  const withdrawn = { isOn: false, needsPermission: true };
  await show([adzuna, makeSource({ ...withdrawn, key: "remotive", name: "Remotive" })]);
  await expect.element(page.getByRole("button", { name: "Purge Remotive" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Purge Adzuna" })).not.toBeInTheDocument();
});
