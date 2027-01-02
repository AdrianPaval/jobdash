import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { localDay } from "../calendar";
import { AddJob, EditJobHere } from "./external-job";
import { SavingLimits } from "./saving";

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({
  addExternal: vi.fn(),
  updateExternal: vi.fn(),
  undoSent: vi.fn(),
}));
vi.mock("../actions", () => server);

const LIMITS = { title: 200, company: 200, url: 2000 };
const CVS = [{ id: "frontend", name: "Frontend", isActive: true, isDamaged: false }];

async function open(children: ReactNode) {
  const { applications, applyNext, errors } = en;
  await render(
    <NextIntlClientProvider locale="en" messages={{ applications, applyNext, errors }}>
      <ToastProvider dismiss="Dismiss">
        <SavingLimits cap={100} isDemo>
          <h1 id="title" tabIndex={-1}>
            Applications
          </h1>
          {children}
        </SavingLimits>
      </ToastProvider>
    </NextIntlClientProvider>,
  );
  await page.getByRole("button").click();
  const dialog = page.getByRole("dialog");
  return {
    dialog,
    title: dialog.getByLabelText("Job title"),
    company: dialog.getByLabelText("Company"),
    link: dialog.getByLabelText("Link to the posting (optional)"),
    press: (name: string) => dialog.getByRole("button", { name, exact: true }).click(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  server.addExternal.mockResolvedValue({ ok: true, value: { id: "x" } });
  server.updateExternal.mockResolvedValue({ ok: true, value: undefined });
});

test("what is missing or wrong is said beside its field, and nothing is sent", async () => {
  const { dialog, title, company, link, press } = await open(<AddJob limits={LIMITS} />);
  await expect.element(title).toHaveFocus();
  await link.fill("javascript:alert(1)");
  await press("Add");
  await expect.element(title).toHaveFocus();
  await expect.element(title).toHaveAccessibleDescription("Enter the job title.");
  await expect.element(company).toHaveAccessibleDescription("Enter the company.");
  await expect
    .element(link)
    .toHaveAccessibleDescription("Enter a full link, starting with https://");
  expect((await axe.run(dialog.element())).violations).toEqual([]);

  await title.fill("Keeper");
  await company.fill("Velaria");
  await press("Add");
  await expect.element(link).toHaveFocus();
  expect(server.addExternal).not.toHaveBeenCalled();
});

test("it joins Apply next, and a link without its beginning gets one", async () => {
  const { dialog, title, company, link, press } = await open(<AddJob limits={LIMITS} />);
  await title.fill("  Keeper ");
  await company.fill("Velaria");
  await link.fill("jobs.example/1");
  await press("Add");
  await expect.element(dialog).not.toBeInTheDocument();
  const job = { title: "Keeper", company: "Velaria", url: "https://jobs.example/1" };
  expect(server.addExternal).toHaveBeenCalledWith({ ...job, sent: null });
  await expect.element(page.getByText("Added to Apply next.", { exact: true })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Add a job by hand" })).toHaveFocus();
});

test("added as sent, it has a CV and a day, and Undo", async () => {
  server.undoSent.mockResolvedValue({ ok: true, value: undefined });
  const { title, company, press } = await open(
    <AddJob limits={LIMITS} cvs={CVS} returnToId="title" />,
  );
  await title.fill("Keeper");
  await company.fill("Velaria");
  await press("Add as sent");
  await expect.element(page.getByText("Marked as sent.", { exact: true })).toBeVisible();
  expect(server.addExternal).toHaveBeenCalledWith({
    ...{ title: "Keeper", company: "Velaria", url: null },
    sent: { cvId: "frontend", sentOn: localDay() },
  });
  await expect.element(page.getByRole("heading", { name: "Applications" })).toHaveFocus();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(server.undoSent).toHaveBeenCalledWith({ id: "x" });
});

test("at the cap the dialog stays open and says so", async () => {
  server.addExternal.mockResolvedValue({ ok: false, message: "errors.cap_reached" });
  const { dialog, title, company, press } = await open(<AddJob limits={LIMITS} />);
  await title.fill("Keeper");
  await company.fill("Velaria");
  await press("Add");
  await expect
    .element(dialog.getByRole("alert"))
    .toHaveTextContent("You can track up to 100 jobs in the demo. Remove one to add another.");
  await expect.element(title).toHaveValue("Keeper");
});

test("the details start as they are, and Escape changes nothing", async () => {
  const external = { title: "Keeper", company: "Velaria", url: "https://jobs.example/1" };
  const { title, link, press } = await open(
    <EditJobHere id="a" external={external} limits={LIMITS} />,
  );
  await title.fill("Something else");
  await userEvent.keyboard("{Escape}");
  const button = page.getByRole("button", { name: "Edit details" });
  await expect.element(button).toHaveFocus();
  await button.click();
  await expect.element(title).toHaveValue("Keeper");
  await link.fill("");
  await press("Save");
  await expect.element(page.getByText("Details saved.", { exact: true })).toBeVisible();
  expect(server.updateExternal).toHaveBeenCalledWith({ id: "a", ...external, url: null });
  await expect.element(button).toHaveFocus();
});
