import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { Postmark } from "./postmark";
import { SaveInPanel, SaveInRow, type SavedJob } from "./save-job";
import { SavingLimits } from "./saving";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({ saveJob: vi.fn(), removeJob: vi.fn() }));
vi.mock("../actions", () => server);

const SAVED: SavedJob = {
  id: "a",
  jobId: 7,
  // Already the 24th in Rome.
  savedAt: new Date("2026-12-23T23:30:00Z"),
  position: 3,
};
let stored: SavedJob | null;

function Page({ Save }: { Save: typeof SaveInRow }) {
  const [saved, setSaved] = useState(stored);
  router.refresh.mockImplementation(() => {
    setSaved(stored);
  });
  const { applyNext, jobs, errors } = en;
  return (
    <NextIntlClientProvider locale="en" messages={{ applyNext, jobs, errors }}>
      <ToastProvider dismiss="Dismiss">
        <SavingLimits cap={100} isDemo>
          <Save jobId={7} title="Beekeeper" saved={saved} />
        </SavingLimits>
      </ToastProvider>
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  stored = null;
  server.saveJob.mockImplementation(() => {
    stored = SAVED;
    return Promise.resolve({ ok: true, value: { id: "a" } });
  });
  server.removeJob.mockImplementation(() => {
    stored = null;
    return Promise.resolve({
      ok: true,
      value: { jobId: 7, undo: { sortOrder: 3, savedAt: SAVED.savedAt } },
    });
  });
});

test.each([
  {
    Save: SaveInRow,
    save: "Save to Apply next: Beekeeper",
    saved: "Saved 24 Dec, #3. Remove from Apply next: Beekeeper",
  },
  {
    Save: SaveInPanel,
    save: "Save to Apply next",
    saved: "Saved · Apply next #3. Remove from Apply next",
  },
])("$save, then remove, then undo", async ({ Save, save, saved }) => {
  const { container } = await render(<Page Save={Save} />);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button(save).click();
  await expect.element(button(saved)).toBeVisible();
  expect(container.querySelector(".stamp-in"), "it stamps in").not.toBeNull();
  expect((await axe.run(container)).violations).toEqual([]);
  await button(saved).click();
  await expect.element(button(save)).toBeVisible();
  await button("Undo").click();
  expect(server.saveJob).toHaveBeenLastCalledWith({
    jobId: 7,
    undo: { sortOrder: 3, savedAt: SAVED.savedAt },
  });
  await expect.element(button(saved)).toHaveFocus();
});

test("a job that was saved before doesn't stamp in", async () => {
  stored = SAVED;
  const { container } = await render(<Page Save={SaveInPanel} />);
  await expect.element(page.getByRole("img", { name: "Saved 24 Dec, #3" })).toBeVisible();
  expect(container.querySelector(".stamp-in")).toBeNull();
});

test("at the cap it says how many a user may keep", async () => {
  server.saveJob.mockResolvedValue({ ok: false, message: "errors.cap_reached" });
  await render(<Page Save={SaveInPanel} />);
  await page.getByRole("button", { name: "Save to Apply next" }).click();
  await expect
    .element(page.getByText("You can track up to 100 jobs in the demo. Remove one to add another."))
    .toBeVisible();
  await expect.element(page.getByRole("button", { name: "Save to Apply next" })).toBeVisible();
});

test.each(["en", "it"] as const)(
  "every postmark keeps its words inside its ring and large enough to read, in %s",
  async (locale) => {
    const { applyNext } = locale === "it" ? it : en;
    const { container } = await render(
      <NextIntlClientProvider locale={locale} messages={{ applyNext }}>
        {(["row", "card", "panel"] as const).map((size) =>
          [1, 88, 888, 1000].map((position) => (
            <Postmark
              key={`${size}${position}`}
              savedAt={SAVED.savedAt}
              position={position}
              size={size}
            />
          )),
        )}
      </NextIntlClientProvider>,
    );
    await document.fonts.ready;
    for (const svg of container.querySelectorAll("svg")) {
      const rings = [...svg.querySelectorAll("circle")].map((ring) => ring.r.baseVal.value);
      const isRow = svg.getBoundingClientRect().width < 40;
      const middle = svg.height.baseVal.value / 2;
      for (const text of svg.querySelectorAll("text")) {
        if (isRow) expect(parseFloat(getComputedStyle(text).fontSize)).toBeGreaterThanOrEqual(10);
        const { x, y, width, height } = text.getBBox();
        // The box is a little higher than the letters, so its middle line is what has to fit.
        const reach = Math.hypot(Math.max(middle - x, x + width - middle), y + height / 2 - middle);
        expect(reach, `${text.textContent} in ${svg.getAttribute("aria-label")}`).toBeLessThan(
          Math.min(...rings) - 0.5,
        );
      }
    }
  },
);
