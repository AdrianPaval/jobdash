import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { DemoLabel, demoKindOf } from "@/features/shell/components/demo-label";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { SandboxSection } from "./sandbox-section";
import { MissingDemoData, WelcomeNote } from "./welcome-note";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({
  loadDemoData: vi.fn(),
  resetSandbox: vi.fn(),
  dismissWelcome: vi.fn(),
}));
vi.mock("../actions", () => server);

const PERSONA = "Alex Rossi (demo)";
// Already the 28th in Rome.
const DELETES_ON = new Date("2027-01-27T23:30:00Z");
const button = (name: string) => page.getByRole("button", { name, exact: true });

function show(children: ReactNode, locale: "en" | "it" = "en") {
  const { sandbox, shell, errors } = locale === "it" ? it : en;
  return render(
    <NextIntlClientProvider locale={locale} messages={{ sandbox, shell, errors }}>
      <ToastProvider dismiss="Close">
        <main id="content" tabIndex={-1}>
          {children}
        </main>
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const action of Object.values(server)) action.mockResolvedValue({ ok: true });
});

test.each([
  ["en", "The jobs are real.", "28 Jan 2027"],
  ["it", "Gli annunci sono reali", "28 gen 2027"],
] as const)("the welcome note in %s", async (locale, real, date) => {
  const note = <WelcomeNote persona={PERSONA} deletesOn={DELETES_ON} hasSampleJobs={false} />;
  const { container } = await show(note, locale);
  for (const text of [real, PERSONA, date]) expect(container.textContent).toContain(text);
  expect((await axe.run(container)).violations).toEqual([]);
});

test("where the jobs are samples, the welcome note doesn't call them real", async () => {
  const { container } = await show(
    <WelcomeNote persona={PERSONA} deletesOn={DELETES_ON} hasSampleJobs />,
  );
  expect(container.textContent).toContain("samples, not real postings");
  expect(container.textContent).not.toContain("The jobs are real");
});

test("dismissing the note keeps the focus on the page", async () => {
  await show(<WelcomeNote persona={PERSONA} deletesOn={DELETES_ON} hasSampleJobs />);
  await button("Dismiss").click();
  await expect.element(page.getByRole("main")).toHaveFocus();
  expect(server.dismissWelcome).toHaveBeenCalledOnce();
  expect(router.refresh).toHaveBeenCalledOnce();
});

test("Reset asks first, and does nothing on Cancel", async () => {
  await show(
    <SandboxSection
      persona={PERSONA}
      sandbox={{ deletesOn: DELETES_ON, isEmpty: false, isSeeded: true }}
    />,
  );
  await button("Reset sandbox").click();
  await expect.element(button("Cancel")).toHaveFocus();
  await button("Cancel").click();
  expect(server.resetSandbox).not.toHaveBeenCalled();
  await button("Reset sandbox").click();
  await button("Reset").click();
  await expect.element(page.getByText("The demo data is ready.")).toBeVisible();
  expect(server.resetSandbox).toHaveBeenCalledOnce();
});

test("the sixth reset of a day says when to try again", async () => {
  server.resetSandbox.mockResolvedValue({ ok: false, message: "errors.reset_limit" });
  await show(
    <SandboxSection
      persona={PERSONA}
      sandbox={{ deletesOn: DELETES_ON, isEmpty: false, isSeeded: true }}
    />,
  );
  await button("Reset sandbox").click();
  await button("Reset").click();
  await expect.element(page.getByText(en.errors.reset_limit)).toBeVisible();
  expect(router.refresh).not.toHaveBeenCalled();
});

test("an empty sandbox offers the demo data, on Account and on Search", async () => {
  const { container } = await show(
    <>
      <MissingDemoData />
      <SandboxSection
        persona={PERSONA}
        sandbox={{ deletesOn: DELETES_ON, isEmpty: true, isSeeded: false }}
      />
    </>,
  );
  expect((await axe.run(container)).violations).toEqual([]);
  await expect.element(button("Reset sandbox")).not.toBeInTheDocument();
  await button("Load demo data").first().click();
  await expect.element(page.getByText("The demo data is ready.")).toBeVisible();
  expect(server.loadDemoData).toHaveBeenCalledOnce();
});

test.each([
  ["production", "user", "Sandbox · demo CV, real jobs"],
  ["production", "member", ""],
  ["production", "admin", ""],
  ["preview", "user", "Demo data: sample jobs, not real postings"],
  ["preview", "admin", "Demo data: sample jobs, not real postings"],
] as const)("the label in %s for the role %s: %s", async (environment, role, text) => {
  const { container } = await show(<DemoLabel kind={demoKindOf(environment, role)} />);
  expect(container.querySelector("main")?.textContent).toBe(text);
});
