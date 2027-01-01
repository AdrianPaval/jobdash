import type { TrendWeek } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import messages from "../../../../messages/en.json";
import { Trend } from "./trend";

const ok = (value: number) => ({ status: "ok", value }) as const;
const week = (day: string, number: TrendWeek["number"], degraded: string[] = []): TrendWeek => ({
  week: day,
  number,
  degraded,
});
const WEEKS = [
  week("2026-11-02", ok(12)),
  week("2026-11-09", { status: "insufficient", n: 18 }),
  week("2026-11-16", ok(4), ["Jobicy", "Fiordo · via Ashby"]),
  week("2026-11-23", ok(1)),
];
const show = (kind: "columns" | "line" = "columns", changedOn: string[] = []) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ insights: messages.insights }}>
      <Trend
        trend={{ weeks: WEEKS, changedOn }}
        kind={kind}
        title="New jobs"
        heading={<h2>New jobs</h2>}
        column="New jobs"
        format={String}
        inWords={(value) => `${value} new jobs`}
      />
    </NextIntlClientProvider>,
  );

test("every week is in the table, newest first, with its gap and its outage in words", async () => {
  const screen = await show();
  await screen.getByRole("radio", { name: "Table" }).click();
  const rows = screen.getByRole("table", { name: "New jobs" }).getByRole("row").elements();
  expect(rows.map((row) => row.textContent)).toEqual([
    "WeekNew jobs",
    "w/c 23 Nov 20261",
    "w/c 16 Nov 20264 · Jobicy and Fiordo · via Ashby unavailable",
    "w/c 9 Nov 2026n = 18, too few to show",
    "w/c 2 Nov 202612",
  ]);
  expect(screen.container.textContent, "only the chart has those").not.toMatch(/Shaded|Dotted/);
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("the arrows read the weeks one by one, and Escape stops", async () => {
  const screen = await show();
  const chart = screen.getByRole("group", { name: /New jobs, chart/ });
  const said = () => chart.element().querySelector("[role=status]")?.textContent;
  chart.element().focus();
  await userEvent.keyboard("{ArrowLeft}");
  expect(said()).toBe("w/c 23 Nov 2026: 1 new jobs");
  await userEvent.keyboard("{ArrowLeft}");
  expect(said()).toBe("w/c 16 Nov 2026: 4 new jobs, Jobicy and Fiordo · via Ashby unavailable");
  await userEvent.keyboard("{Home}{ArrowRight}");
  expect(said()).toBe("w/c 9 Nov 2026: n = 18, too few to show");
  await userEvent.keyboard("{Escape}");
  expect(said()).toBe("");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("a week without a number is a gap in the line, and only real marks are drawn", async () => {
  const screen = await show("line");
  const marks = (name: string) =>
    screen.container.querySelector(`svg [data-mark=${name}]`)?.getAttribute("d") ?? "";
  // One part before the gap and one after it.
  expect(marks("line").match(/M/g)).toHaveLength(2);
  expect(marks("gap").match(/M/g)).toHaveLength(1);
  expect(marks("outage").match(/M/g)).toHaveLength(1);
  expect(marks("method")).toBe("");
  expect(screen.container.textContent).toContain(
    "Shaded weeks: a source was unavailable: Jobicy and Fiordo · via Ashby (w/c 16 Nov).",
  );
});

test("a new way of counting is marked on the chart and told under it", async () => {
  const screen = await show("line", ["2026-11-18"]);
  expect(screen.container.querySelectorAll("svg [data-mark=method]")).toHaveLength(5);
  expect(screen.container.textContent).toContain("changed on 18 Nov 2026");
  await screen.getByRole("radio", { name: "Table" }).click();
  expect(screen.container.textContent, "with the table too").toContain("changed on 18 Nov 2026");
});
