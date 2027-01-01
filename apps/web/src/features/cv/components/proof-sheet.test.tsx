import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { fictionalCv, WORDS } from "../testing/fictional-cv";
import { ProofSheet } from "./proof-sheet";

const pdf = vi.hoisted(() => ({
  makePdf: vi.fn<() => Promise<Blob>>(),
  showPages:
    vi.fn<
      (file: Blob, box: unknown, options: { onFirstPage: (n: number) => void }) => Promise<void>
    >(),
}));
vi.mock("../pdf/make-pdf", () => ({ makePdf: pdf.makePdf }));
vi.mock("../pdf/show-pages", () => ({ showPages: pdf.showPages }));

const t = en.cvs.export;
const onClosed = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  pdf.makePdf.mockResolvedValue(new Blob(["pdf"]));
  pdf.showPages.mockImplementation((_file, _box, { onFirstPage }) => {
    onFirstPage(2);
    return Promise.resolve();
  });
});

function Page({ id = "cv-1", checks = [] }: { id?: string; checks?: string[] }) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <NextIntlClientProvider locale="en" messages={{ cvs: en.cvs }}>
      <ToastProvider dismiss="Dismiss">
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          Open
        </button>
        <ProofSheet
          {...{ id, checks, isOpen, onClosed }}
          name="Frontend"
          cv={fictionalCv("it")}
          template="compact"
          language="it"
          words={WORDS.it}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      </ToastProvider>
    </NextIntlClientProvider>
  );
}
const button = (name: string) => page.getByRole("button", { name });

test("the PDF can be downloaded once it is there, and the sheet says which it is", async () => {
  const { promise, resolve } = Promise.withResolvers<Blob>();
  pdf.makePdf.mockReturnValue(promise);
  await render(<Page />);
  await expect.element(page.getByText(t.preparing)).toBeVisible();
  await expect.element(page.getByText("Compact · IT")).toBeVisible();
  await expect.element(page.getByText("Alex-Rossi-CV-IT.pdf")).toBeVisible();
  await expect.element(button(t.download)).toBeDisabled();
  resolve(new Blob(["pdf"]));
  await expect.element(page.getByText("2 pages")).toBeVisible();
  await expect.element(page.getByText(t.preparing)).not.toBeInTheDocument();
  await button(t.download).click();
  await expect.element(page.getByText("Downloaded “Alex-Rossi-CV-IT.pdf”.")).toBeVisible();
  await expect.poll(() => onClosed.mock.calls).toEqual([[false]]);
});

test("what is missing is asked about once for each CV, and Fix it leads to it", async () => {
  const checks = ["Add your full name.", "Add a start date."];
  const screen = await render(<Page checks={checks} />);
  await expect.element(page.getByText("Before you send it: 2 things to check")).toBeVisible();
  await expect.element(page.getByRole("listitem").first()).toHaveTextContent(checks[0] ?? "");
  await expect.element(page.getByText("2 pages")).toBeVisible();
  await expect.element(button(t.download)).toBeDisabled();
  await button(t.fix).click();
  await expect.poll(() => onClosed.mock.calls).toEqual([[true]]);

  await button("Open").click();
  await button(t.anyway).click();
  await expect.element(button(t.download)).toBeEnabled();
  await page.getByRole("button", { name: t.close }).click();
  await expect.poll(() => onClosed.mock.lastCall).toEqual([false]);
  await button("Open").click();
  await expect.element(button(t.download)).toBeEnabled();
  await expect.element(page.getByText(t.once)).not.toBeInTheDocument();

  await screen.unmount();
  await render(<Page id="cv-2" checks={checks} />);
  await expect.element(page.getByText(t.once)).toBeVisible();
});

test("a PDF that can't be made says so and can be tried again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  pdf.makePdf.mockRejectedValueOnce(new Error("offline"));
  await render(<Page />);
  await expect.element(page.getByRole("alert").getByText(t.failed)).toBeVisible();
  await expect.element(button(t.download)).toBeDisabled();
  await button(t.retry).click();
  await expect.element(button(t.download)).toBeEnabled();
});

test("a browser that can't draw the pages can still download them", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  pdf.showPages.mockRejectedValue(new Error("too old"));
  await render(<Page />);
  await expect.element(page.getByText(t.noPreview)).toBeVisible();
  await expect.element(button(t.download)).toBeEnabled();
});
