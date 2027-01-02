import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { localDay } from "../calendar";
import type { CvChoice } from "./cv-select";
import { MarkSent } from "./mark-sent";
import { SavingLimits } from "./saving";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({ markSent: vi.fn(), undoSent: vi.fn() }));
vi.mock("../actions", () => server);

const CVS: CvChoice[] = [
  { id: "general", name: "General", isActive: false, isDamaged: false },
  { id: "frontend", name: "Frontend", isActive: true, isDamaged: false },
  { id: "old", name: "Old one", isActive: false, isDamaged: true },
];
const onSent = vi.fn();

async function open(cvs = CVS, locale: "en" | "it" = "en") {
  const messages = locale === "it" ? it : en;
  const { applications, applyNext, errors } = messages;
  await render(
    <NextIntlClientProvider locale={locale} messages={{ applications, applyNext, errors }}>
      <ToastProvider dismiss="Dismiss">
        <SavingLimits cap={100} isDemo={false}>
          <MarkSent
            target={{ jobId: 7 }}
            title="Beekeeper"
            company="Fiordo"
            cvs={cvs}
            onSent={onSent}
          />
        </SavingLimits>
      </ToastProvider>
    </NextIntlClientProvider>,
  );
  await page.getByRole("button").click();
  const dialog = page.getByRole("dialog");
  return {
    dialog,
    cv: dialog.getByRole("combobox"),
    day: dialog.getByLabelText(applications.dateSent),
    confirm: dialog.getByRole("button", { name: applications.markSent }),
  };
}

const daysFromNow = (days: number) => {
  const now = new Date();
  return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12));
};

beforeEach(() => {
  vi.clearAllMocks();
  server.markSent.mockResolvedValue({ ok: true, value: { id: "x" } });
});

test("it proposes the active CV and today, and sends what was chosen", async () => {
  const { dialog, cv, day, confirm } = await open();
  await expect.element(dialog).toHaveAccessibleDescription("Beekeeper · Fiordo");
  await expect.element(cv).toHaveValue("frontend");
  await expect.element(cv).toHaveAccessibleDescription(/^Your active CV\. We keep a copy/);
  await expect.element(day).toHaveValue(localDay());
  await expect
    .element(dialog.getByRole("option", { name: "Old one (needs repair)" }))
    .toBeDisabled();
  expect((await axe.run(dialog.element())).violations).toEqual([]);

  await cv.selectOptions("general");
  await expect.element(cv).toHaveAccessibleDescription(/^We keep a copy/);
  await day.fill("2026-12-23");
  await confirm.click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(server.markSent).toHaveBeenCalledWith({
    target: { jobId: 7 },
    cvId: "general",
    sentOn: "2026-12-23",
  });
  expect(onSent).toHaveBeenCalledOnce();
});

test("no CV is a choice, and the only one without a CV that can be read", async () => {
  const { cv, confirm } = await open([{ id: "old", name: "Old", isActive: true, isDamaged: true }]);
  await expect.element(cv).toHaveValue("");
  await expect.element(cv).toHaveAccessibleDescription(en.applications.noCvHelp);
  await confirm.click();
  expect(server.markSent.mock.calls[0]?.[0]).toMatchObject({ cvId: null });
});

test("a day that hasn't come, or none, is refused beside the field", async () => {
  const { day, confirm } = await open();
  for (const [value, message] of [
    [daysFromNow(1), en.applications.futureDay],
    ["", en.applications.noDay],
  ] as const) {
    await day.fill(value);
    await confirm.click();
    await expect.element(day).toHaveAccessibleDescription(message);
    await expect.element(day).toHaveFocus();
  }
  expect(server.markSent).not.toHaveBeenCalled();
});

test("the day is there in words, in the page's language", async () => {
  const { dialog, day } = await open(CVS, "it");
  await day.fill("2027-01-02");
  await expect.element(dialog.getByText("sabato 2 gennaio 2027")).toBeVisible();
});

test("what the server refuses stays in the dialog, and Escape leaves everything as it was", async () => {
  server.markSent.mockResolvedValue({ ok: false, message: "errors.cap_reached" });
  const { dialog, confirm } = await open();
  await confirm.click();
  await expect
    .element(dialog.getByText("You can track up to 100 jobs. Remove one to add another."))
    .toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Mark as sent: Beekeeper" })).toHaveFocus();
  expect(onSent).not.toHaveBeenCalled();
});
