import type { Move, NextStep } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { localDay } from "../calendar";
import { ChangeCv } from "./change-cv";
import { DaysAgo } from "./days-ago";
import { DeleteApplication } from "./delete-application";
import { EditHistory } from "./edit-history";
import { NextStepCard } from "./next-step";
import { Notes } from "./notes";
import { TrackingStrip } from "./tracking-strip";
import { WhatNext } from "./what-next";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({
  moveOn: vi.fn(),
  undoMove: vi.fn(),
  editHistory: vi.fn(),
  setNextStep: vi.fn(),
  undoSent: vi.fn(),
  setNotes: vi.fn(),
  changeSentCv: vi.fn(),
  deleteApplication: vi.fn(),
}));
vi.mock("../actions", () => server);

const DONE = { ok: true, value: undefined };
const t = en.applications;
const HISTORY: Move[] = [
  { status: "applied", on: "2026-12-01" },
  { status: "interviewing", on: "2026-12-10" },
];
const wrap = (children: ReactNode) => (
  <NextIntlClientProvider
    locale="en"
    messages={{ applications: t, errors: en.errors, cvs: en.cvs }}
  >
    <ToastProvider dismiss="Dismiss">{children}</ToastProvider>
  </NextIntlClientProvider>
);
const button = (name: string) => page.getByRole("button", { name, exact: true });

beforeEach(() => {
  vi.clearAllMocks();
});

test("a move is of today, and Undo sends back what it cleared", async () => {
  const cleared = { on: "2027-01-05", label: null };
  server.moveOn.mockResolvedValue({ ok: true, value: { eventId: "e1", cleared } });
  server.undoMove.mockResolvedValue(DONE);
  const screen = await render(wrap(<WhatNext id="a" history={HISTORY} />));
  const names = page.getByRole("group", { name: t.whatNext }).getByRole("button");
  expect(names.elements().map(({ textContent }) => textContent)).toEqual([
    ...["Offer", "Rejected", "Withdrawn", "Applied"],
  ]);
  await button("Rejected").click();
  await expect.element(page.getByText("Moved to Rejected, today.")).toBeVisible();
  const on = localDay();
  expect(server.moveOn).toHaveBeenCalledWith({ id: "a", seen: HISTORY, to: "rejected", on });
  await screen.rerender(
    wrap(<WhatNext id="a" history={[...HISTORY, { status: "rejected", on }]} />),
  );
  await expect.element(button("Interviewing")).toHaveFocus();
  await button("Undo").click();
  expect(server.undoMove).toHaveBeenCalledWith({ id: "a", eventId: "e1", cleared });
});

test("a move from an old tab says so and reads the page again", async () => {
  server.moveOn.mockResolvedValue({ ok: false, message: "errors.changed" });
  await render(wrap(<WhatNext id="a" history={HISTORY} />));
  await button("Offer").click();
  await expect.element(page.getByText(en.errors.changed)).toBeVisible();
  expect(router.refresh).toHaveBeenCalled();
});

async function openHistory(history = HISTORY) {
  await render(
    wrap(
      <>
        <h1 id="top" tabIndex={-1}>
          Beekeeper
        </h1>
        <EditHistory id="a" title="Beekeeper" company="Fiordo" history={history} titleId="top" />
      </>,
    ),
  );
  await button(t.editHistory).click();
  const dialog = page.getByRole("dialog");
  return { dialog, save: dialog.getByRole("button", { name: t.save }) };
}

test("the history is edited as a whole, and only when saved", async () => {
  server.editHistory.mockResolvedValue(DONE);
  const { dialog, save } = await openHistory([
    ...HISTORY,
    { status: "offer", on: "2026-12-15" },
    { status: "rejected", on: "2026-12-20" },
  ]);
  expect((await axe.run(dialog.element())).violations).toEqual([]);
  await dialog.getByLabelText("Interviewing").fill("2026-12-09");
  await dialog.getByRole("button", { name: "Remove “Rejected”" }).click();
  await dialog.getByRole("button", { name: "Remove “Offer”" }).click();
  await expect.element(dialog.getByText("2 moves will be removed when you save.")).toBeVisible();
  expect(server.editHistory).not.toHaveBeenCalled();
  await save.click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(server.editHistory.mock.calls[0]?.[0]).toMatchObject({
    id: "a",
    days: ["2026-12-01", "2026-12-09"],
  });
  expect(server.editHistory.mock.calls[0]?.[0].seen).toHaveLength(4);
});

test("a day out of order is refused at its field, which names the limit", async () => {
  const { dialog, save } = await openHistory();
  const day = dialog.getByLabelText("Interviewing");
  await day.fill("2026-11-30");
  await save.click();
  await expect
    .element(day)
    .toHaveAccessibleDescription("It can’t be before the previous move, on 1 Dec.");
  await expect.element(day).toHaveFocus();
  expect(server.editHistory).not.toHaveBeenCalled();
});

test("the first sent can't be removed: alone, it is only not sent after all", async () => {
  const { dialog } = await openHistory();
  await dialog.getByRole("button", { name: "Remove “Interviewing”" }).click();
  await expect.element(dialog.getByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  await expect.element(button(t.editHistory)).toHaveFocus();
});

test("with only sent in it, the history offers not sent after all", async () => {
  server.undoSent.mockResolvedValue(DONE);
  const { dialog } = await openHistory(HISTORY.slice(0, 1));
  await expect.element(dialog.getByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  await dialog.getByRole("button", { name: t.notSent }).click();
  await expect.element(page.getByRole("heading", { name: "Beekeeper" })).toHaveFocus();
  expect(router.push).not.toHaveBeenCalled();
});

const nextStep = (step: NextStep | null) =>
  wrap(<NextStepCard id="a" nextStep={step} serverDay={localDay()} />);

test("a next step is planned in its place, and Escape leaves it", async () => {
  server.setNextStep.mockResolvedValue({ ok: true, value: { previous: null } });
  const screen = await render(nextStep(null));
  await button(t.addNext).click();
  await expect.element(page.getByLabelText(t.nextDay)).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  await expect.element(button(t.addNext)).toHaveFocus();

  await button(t.addNext).click();
  await button(t.save).click();
  await expect.element(page.getByLabelText(t.nextDay)).toHaveAccessibleDescription(t.noDay);
  await page.getByLabelText(t.nextDay).fill("2027-02-01");
  await page.getByLabelText(t.nextWhat).fill(" Call ");
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByText(t.nextSaved)).toBeVisible();
  const planned = { on: "2027-02-01", label: "Call" };
  expect(server.setNextStep).toHaveBeenCalledWith({ id: "a", nextStep: planned });
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("a step whose day has passed is overdue, and Done can be undone", async () => {
  const late = { on: "2026-01-01", label: "Follow up" };
  server.setNextStep.mockResolvedValue({ ok: true, value: { previous: late } });
  await render(nextStep(late));
  await expect.element(page.getByText(t.overdue)).toBeVisible();
  await button(t.done).click();
  expect(server.setNextStep).toHaveBeenLastCalledWith({ id: "a", nextStep: null });
  await button(t.undo).click();
  expect(server.setNextStep).toHaveBeenLastCalledWith({ id: "a", nextStep: late });
});

test("only one that waits for an answer says that there was none", async () => {
  const old = <DaysAgo day="2026-01-01" serverDay="2026-01-25" />;
  const quiet = <DaysAgo day="2026-01-01" serverDay="2026-01-25" quietAfter={21} />;
  const screen = await render(wrap(old));
  await expect.element(screen.getByText(/days ago$/)).toBeVisible();
  await screen.rerender(wrap(quiet));
  await expect.element(screen.getByText(/^No reply for \d+ days$/)).toBeVisible();
});

test("a long history folds in a list, and the page shows all of it", async () => {
  const long = Array.from({ length: 7 }, (_, n): Move => ({
    status: n % 2 ? "interviewing" : "applied",
    on: `2026-12-0${n + 1}`,
  }));
  const screen = await render(wrap(<TrackingStrip history={long} isFolded />));
  const stops = () =>
    screen
      .getByRole("listitem")
      .elements()
      .map(({ textContent }) => textContent);
  expect(stops()).toEqual(["Applied1 Dec", "4 more moves", "Interviewing6 Dec", "Applied7 Dec"]);
  await screen.rerender(wrap(<TrackingStrip history={long.slice(0, 5)} isFolded />));
  expect(stops()).toHaveLength(5);
  await screen.rerender(wrap(<TrackingStrip history={long} />));
  expect(stops()).toHaveLength(7);
});

test("notes save by themselves as they are typed, and stop at their limit", async () => {
  server.setNotes.mockResolvedValue(DONE);
  const screen = await render(wrap(<Notes id="a" notes="" max={20} />));
  const field = page.getByLabelText(t.notes, { exact: true });
  await expect.element(field).toHaveAccessibleDescription(t.notesHint);
  await userEvent.type(field, "Ask Ada");
  await expect
    .poll(() => server.setNotes.mock.calls.at(-1))
    .toEqual([{ id: "a", notes: "Ask Ada" }]);
  await expect.element(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  await expect.element(page.getByText(/characters$/)).not.toBeInTheDocument();
  await userEvent.type(field, " about the workshop");
  await expect.element(field).toHaveValue("Ask Ada about the wo");
  await expect.element(page.getByText("20 of 20 characters")).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("notes that can't be saved stay, say so, and go again", async () => {
  server.setNotes.mockRejectedValueOnce(new Error("offline"));
  server.setNotes.mockResolvedValue(DONE);
  await render(wrap(<Notes id="a" notes="Old" max={5000} />));
  const field = page.getByLabelText(t.notes, { exact: true });
  await field.fill("New");
  await expect.element(page.getByText(en.cvs.retrying)).toBeVisible();
  await expect.element(field).toHaveValue("New");
  await expect.element(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  expect(server.setNotes).toHaveBeenCalledTimes(2);
});

const CVS = [
  { id: "active", name: "Frontend", isActive: true, isDamaged: false },
  { id: "other", name: "General", isActive: false, isDamaged: false },
];
const change = (recorded: { cvId: string | null } | null) =>
  wrap(<ChangeCv id="a" title="Beekeeper" company="Fiordo" cvs={CVS} recorded={recorded} />);

test("changing the CV sent starts at the one recorded, warns, and has no Undo", async () => {
  server.changeSentCv.mockResolvedValue(DONE);
  await render(change({ cvId: "other" }));
  await button(t.changeCv).click();
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByRole("combobox")).toHaveValue("other");
  await expect.element(dialog.getByText(t.replaces)).toBeVisible();
  await dialog.getByRole("combobox").selectOptions("");
  await dialog.getByRole("button", { name: t.save }).click();
  await expect.element(page.getByText(t.cvChanged)).toBeVisible();
  expect(server.changeSentCv).toHaveBeenCalledWith({ id: "a", cvId: null });
  await expect.element(button(t.undo)).not.toBeInTheDocument();
});

test("without a CV recorded, the active one is suggested", async () => {
  await render(change(null));
  await button(t.recordCv).click();
  await expect.element(page.getByRole("dialog").getByRole("combobox")).toHaveValue("active");
  await expect.element(page.getByText(t.replaces)).not.toBeInTheDocument();
});

test("deleting always asks, and says what goes", async () => {
  server.deleteApplication.mockResolvedValue(DONE);
  const screen = await render(wrap(<DeleteApplication id="a" hasCv list="/applications" />));
  await button(t.delete).click();
  const dialog = page.getByRole("alertdialog");
  await expect.element(dialog).toHaveAccessibleDescription(t.deleteText);
  await expect.element(dialog.getByRole("button", { name: t.cancel })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(server.deleteApplication).not.toHaveBeenCalled();
  await button(t.delete).click();
  await dialog.getByRole("button", { name: t.delete }).click();
  await expect.poll(() => router.push.mock.calls).toEqual([["/applications"]]);
  await screen.rerender(wrap(<DeleteApplication id="a" hasCv={false} list="/applications" />));
  await button(t.delete).click();
  await expect.element(dialog).toHaveAccessibleDescription(t.deleteTextNoCv);
});
