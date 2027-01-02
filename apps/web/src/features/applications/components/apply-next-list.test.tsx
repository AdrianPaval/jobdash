import type { JobRow, ApplyNextRow } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { startTransition, use, useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { NoCv } from "@/features/jobs/no-cv";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { ApplyNextList } from "./apply-next-list";
import { SavingLimits } from "./saving";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const server = vi.hoisted(() => ({
  saveJob: vi.fn(),
  removeJob: vi.fn(),
  reorderJobs: vi.fn(),
  resortJobs: vi.fn(),
  addExternal: vi.fn(),
  updateExternal: vi.fn(),
  markSent: vi.fn(),
  undoSent: vi.fn(),
}));
vi.mock("../actions", () => server);

const job = (id: number, title: string, percent: number | null): JobRow => ({
  id,
  title,
  company: "Fiordo",
  workMode: "remote",
  location: "Anywhere",
  postedAt: new Date("2026-12-20T09:00:00Z"),
  isNew: false,
  salary: null,
  applyUrl: `https://source.example/${id}/apply`,
  attribution: { source: "Jobicy", url: `https://source.example/${id}`, rel: "noopener" },
  alsoOn: [],
  skills: [],
  match: { percent, have: 3, of: 6 },
});
const savedAt = new Date("2026-12-23T09:00:00Z");
const saved = (id: string, one: JobRow, closedAt: Date | null = null): ApplyNextRow => ({
  id,
  savedAt,
  closedAt,
  job: one,
  external: null,
});
const A = saved("a", job(1, "Beekeeper", 53));
const B = saved("b", job(2, "Toolmaker", null));
const C: ApplyNextRow = {
  id: "c",
  savedAt,
  closedAt: null,
  job: null,
  external: { title: "Lighthouse Engineer", company: "Velaria", url: null },
};
const GONE = saved("d", job(4, "Analyst", 80), new Date("2026-12-12T12:00:00Z"));

/** The page around the list, which reads the list again when it is asked to refresh. */
function Page({
  rows,
  gone = [],
  noCv = null,
}: {
  rows: ApplyNextRow[];
  gone?: ApplyNextRow[];
  noCv?: NoCv | null;
}) {
  const [answer, setAnswer] = useState<string[] | Promise<string[]>>(
    [...rows, ...gone].map(({ id }) => id),
  );
  const ids = answer instanceof Promise ? use(answer) : answer;
  // Like the real one, a transition that waits for the server.
  router.refresh.mockImplementation(() => {
    startTransition(() => {
      setAnswer(new Promise((done) => setTimeout(() => done([...stored]))));
    });
  });
  const { applications, applyNext, jobs, errors } = en;
  const of = (group: ApplyNextRow[]) =>
    ids.flatMap((id) => group.find((row) => row.id === id) ?? []);
  return (
    <NextIntlClientProvider
      locale="en"
      messages={{ applications, applyNext, jobs, errors }}
      timeZone="Europe/Rome"
    >
      <ToastProvider dismiss="Dismiss">
        <SavingLimits cap={100} isDemo={false}>
          <ApplyNextList
            waiting={of(rows)}
            gone={of(gone)}
            noCv={noCv}
            cvs={[]}
            limits={{ title: 200, company: 200, url: 2000 }}
          />
        </SavingLimits>
      </ToastProvider>
    </NextIntlClientProvider>
  );
}

/** What the server keeps. */
let stored: string[];
beforeEach(() => {
  vi.clearAllMocks();
  stored = ["a", "b", "c", "d"];
  server.reorderJobs.mockImplementation(({ ids }: { ids: string[] }) => {
    const slots = ids.map((id) => stored.indexOf(id)).sort((x, y) => x - y);
    const next = [...stored];
    slots.forEach((slot, index) => (next[slot] = ids[index] ?? ""));
    stored = next;
    return Promise.resolve({ ok: true });
  });
  server.removeJob.mockImplementation(({ id }: { id: string }) => {
    const sortOrder = stored.indexOf(id) + 1;
    stored = stored.filter((one) => one !== id);
    const value = id === "c" ? null : { jobId: 2, undo: { sortOrder, savedAt } };
    return Promise.resolve({ ok: true, value });
  });
});

const items = () =>
  page
    .getByRole("list")
    .first()
    .getByRole("listitem")
    .elements()
    .map((item) => item.getAttribute("data-saved"));
const button = (name: string) => page.getByRole("button", { name, exact: true });
const announced = (text: string) => page.getByRole("status").filter({ hasText: text });

test("a job moves by keyboard, says where it went, and keeps the focus on its arrow", async () => {
  await render(<Page rows={[A, B, C]} />);
  button("Move up: Lighthouse Engineer").element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(announced("Moved to position 2 of 3.")).toBeInTheDocument();
  await expect.poll(items).toEqual(["a", "c", "b"]);
  await expect.element(button("Move up: Lighthouse Engineer")).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await expect.element(announced("Moved to position 1 of 3.")).toBeInTheDocument();
  await expect.poll(items).toEqual(["c", "a", "b"]);

  // At the top the arrow does nothing more, but keeps the focus.
  const arrow = button("Move up: Lighthouse Engineer");
  await expect.element(arrow).toHaveAttribute("aria-disabled", "true");
  await expect.element(arrow).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(server.reorderJobs.mock.calls).toEqual([[{ ids: ["c", "b"] }], [{ ids: ["c", "a"] }]]);
});

test("two moves to the same place are both announced, and Move down keeps the focus", async () => {
  await render(<Page rows={[A, B, C]} />);
  const says = announced("Moved to position 2 of 3.");
  await button("Move down: Beekeeper").click();
  await expect.element(says).toBeInTheDocument();
  await expect.element(button("Move down: Beekeeper")).toHaveFocus();
  const first = page.getByText("Moved to position 2 of 3.").element();
  await button("Move down: Toolmaker").click();
  await expect.poll(items).toEqual(["a", "b", "c"]);
  await expect.element(says).toBeInTheDocument();
  expect(first.isConnected, "the old words made room for new ones").toBe(false);
});

test("an order that wasn't kept goes back, and says so", async () => {
  server.reorderJobs.mockRejectedValue(new Error("offline"));
  await render(<Page rows={[A, B, C]} />);
  await button("Move down: Beekeeper").click();
  await expect.element(announced(en.errors.unexpected)).toBeVisible();
  await expect.poll(items).toEqual(["a", "b", "c"]);
});

test("a re-sort can be undone", async () => {
  server.resortJobs.mockImplementation(() => {
    const previous = ["a", "b", "c"];
    stored = ["b", "a", "c", "d"];
    return Promise.resolve({ ok: true, value: { previous } });
  });
  await render(<Page rows={[A, B, C]} />);
  await button("Re-sort by match").click();
  await expect.poll(items).toEqual(["b", "a", "c"]);
  await expect.element(announced(en.applyNext.resorted)).toBeVisible();
  await button("Undo").click();
  await expect.poll(items).toEqual(["a", "b", "c"]);
  await expect.element(announced("Undone.")).toBeVisible();
  await expect.element(button("Re-sort by match")).toHaveFocus();
});

test("without a CV the re-sort is off and says why, and the arrows still work", async () => {
  await render(<Page rows={[A, B]} noCv={{ why: "none", href: "/cvs?new=1" }} />);
  const resort = button("Re-sort by match: Add a CV to re-sort by match");
  await expect.element(resort).toHaveAttribute("aria-disabled", "true");
  resort.element().focus();
  await userEvent.keyboard("{Enter}");
  expect(server.resortJobs).not.toHaveBeenCalled();
  await expect
    .element(page.getByRole("link", { name: "Add a CV to re-sort by match" }))
    .toHaveAttribute("href", "/cvs?new=1");
  await expect.element(page.getByText("Matches 3 of 6 skills")).not.toBeInTheDocument();
  await button("Move down: Beekeeper").click();
  await expect.poll(items).toEqual(["b", "a"]);
});

test("a removed job gives the focus to the next one, and Undo brings both back", async () => {
  server.saveJob.mockImplementation(() => {
    stored = ["a", "b", "c", "d"];
    return Promise.resolve({ ok: true, value: { id: "b" } });
  });
  await render(<Page rows={[A, B, C]} />);
  button("More actions: Toolmaker").element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("menu")).toBeVisible();
  expect((await axe.run(page.getByRole("menu").element())).violations).toEqual([]);
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect.poll(items).toEqual(["a", "c"]);
  const row = (id: string) => () => document.activeElement?.getAttribute("data-saved") === id;
  await expect.poll(row("c")).toBe(true);
  await button("Undo").click();
  expect(server.saveJob).toHaveBeenCalledWith({ jobId: 2, undo: { sortOrder: 2, savedAt } });
  await expect.poll(items).toEqual(["a", "b", "c"]);
  await expect.poll(row("b")).toBe(true);
});

test("an external job asks before it goes, because it can't come back", async () => {
  await render(<Page rows={[A, C]} />);
  const remove = async () => {
    await button("More actions: Lighthouse Engineer").click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
  };
  await remove();
  const dialog = page.getByRole("alertdialog", { name: "Remove this job?" });
  await expect.element(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(button("More actions: Lighthouse Engineer")).toHaveFocus();
  expect(server.removeJob).not.toHaveBeenCalled();

  await remove();
  await dialog.getByRole("button", { name: "Yes, remove" }).click();
  await expect.poll(items).toEqual(["a"]);
  await expect.element(announced(en.applyNext.removed)).toBeVisible();
  await expect.poll(() => document.activeElement?.getAttribute("data-saved")).toBe("a");
  await expect.element(button("Undo")).not.toBeInTheDocument();
});

test("the details of an external job are edited from its menu, and those of ours aren't", async () => {
  server.updateExternal.mockResolvedValue({ ok: true });
  await render(<Page rows={[A, C]} />);
  await button("More actions: Beekeeper").click();
  await expect.element(page.getByRole("menuitem", { name: "Remove" })).toBeVisible();
  await expect
    .element(page.getByRole("menuitem", { name: "Edit details" }))
    .not.toBeInTheDocument();
  await userEvent.keyboard("{Escape}");

  await button("More actions: Lighthouse Engineer").click();
  await page.getByRole("menuitem", { name: "Edit details" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit details" });
  await expect.element(dialog.getByLabelText("Job title")).toHaveFocus();
  await dialog.getByLabelText("Company").fill("Orsa");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(server.updateExternal).toHaveBeenCalledWith({
    ...{ id: "c", title: "Lighthouse Engineer", company: "Orsa", url: null },
  });
  await expect.element(button("More actions: Lighthouse Engineer")).toHaveFocus();
});

test("a job with notes asks before it goes, and keeps them on Cancel", async () => {
  await render(<Page rows={[A, B]} />);
  const removeNow = server.removeJob.getMockImplementation();
  server.removeJob.mockImplementation((job: { id: string; isAsked: boolean }) =>
    job.isAsked ? removeNow?.(job) : Promise.resolve({ ok: false, message: "errors.has_notes" }),
  );
  const remove = async () => {
    await button("More actions: Toolmaker").click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
  };
  await remove();
  const dialog = page.getByRole("alertdialog", { name: en.applyNext.notesTitle });
  await expect.element(dialog).toHaveAccessibleDescription(en.applyNext.notesText);
  await userEvent.keyboard("{Escape}");
  await expect.element(button("More actions: Toolmaker")).toHaveFocus();
  expect(items()).toEqual(["a", "b"]);

  await remove();
  await dialog.getByRole("button", { name: "Yes, remove" }).click();
  await expect.poll(items).toEqual(["a"]);
});

test("external and closed jobs are drawn, on a wide page and on a phone", async () => {
  const { container } = await render(<Page rows={[A, B, C]} gone={[GONE]} />);
  for (const [width, height] of [
    [1100, 800],
    [360, 800],
  ] as const) {
    await page.viewport(width, height);
    expect((await axe.run(container)).violations).toEqual([]);
    expect(container.scrollWidth).toBeLessThanOrEqual(width);
    await expect.element(page.getByText("External", { exact: true })).toBeVisible();
    await expect.element(page.getByText("No longer listed since 12 Dec")).toBeVisible();
    // The phone has no match column, so the reason line has the match.
    const isWide = width > 768;
    const stamps = page.getByRole("img", { name: "Saved 23 Dec, #1" });
    if (isWide) await expect.element(stamps).toBeVisible();
    else await expect.element(page.getByText("53% · Matches 3 of 6 skills")).toBeVisible();
  }
  await expect.element(button("Remove: Analyst")).toBeVisible();
  await expect.element(button("More actions: Analyst")).not.toBeInTheDocument();
});

test("a job marked as sent gives the focus to the next one, and Undo brings both back", async () => {
  server.markSent.mockImplementation(({ target }: { target: { id: string } }) => {
    stored = stored.filter((id) => id !== target.id);
    return Promise.resolve({ ok: true, value: { id: target.id } });
  });
  server.undoSent.mockImplementation(() => {
    stored = ["a", "b", "c", "d"];
    return Promise.resolve({ ok: true });
  });
  await render(<Page rows={[A, B, C]} gone={[GONE]} />);
  await expect.element(button("Mark as sent: Analyst")).toBeVisible();
  await button("Mark as sent: Toolmaker").click();
  await page.getByRole("dialog").getByRole("button", { name: "Mark as sent" }).click();
  await expect.poll(items).toEqual(["a", "c"]);
  expect(server.markSent.mock.calls[0]?.[0]).toMatchObject({ target: { id: "b" }, cvId: null });
  const row = (id: string) => () => document.activeElement?.getAttribute("data-saved") === id;
  await expect.poll(row("c")).toBe(true);
  await button("Undo").click();
  await expect.poll(items).toEqual(["a", "b", "c"]);
  await expect.element(announced("Back in Apply next, not sent.")).toBeVisible();
  await expect.poll(row("b")).toBe(true);
});
