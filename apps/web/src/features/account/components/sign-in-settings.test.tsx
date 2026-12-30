import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { GitHubButton } from "@/features/sign-in/components/github-button";
import { DeleteAccount } from "./delete-account";
import { SignInSettings } from "./sign-in-settings";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({ unlinkGitHub: vi.fn(), deleteAccount: vi.fn() }));
vi.mock("../actions", () => server);
/** The auth client keeps the `fetch` that is there when it is made, which is at import. */
const network = vi.hoisted(() => {
  const fetch = vi.fn<typeof window.fetch>();
  const real = window.fetch;
  window.fetch = (...args) => (fetch.getMockImplementation() ? fetch(...args) : real(...args));
  return { fetch };
});

const t = en.accountSettings;
const button = (name: string) => page.getByRole("button", { name, exact: true });
const BOTH = { hasPassword: true, hasGitHub: true, hasTwoFactor: false };

const show = (props: Partial<Parameters<typeof SignInSettings>[0]> = {}) =>
  render(
    <NextIntlClientProvider
      locale="en"
      messages={{ accountSettings: en.accountSettings, signIn: en.signIn, errors: en.errors }}
    >
      <ToastProvider dismiss="Close">
        <main>
          <h2 id="heading" tabIndex={-1}>
            {t.signIn}
          </h2>
          <SignInSettings
            {...{ methods: BOTH, isOwner: false, headingId: "heading", canLinkGitHub: true }}
            {...props}
          />
          <DeleteAccount />
        </main>
      </ToastProvider>
    </NextIntlClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

test("someone with only GitHub is offered a password, and nothing that would lock them out", async () => {
  const { container } = await show({ methods: { ...BOTH, hasPassword: false } });
  await expect.element(button(t.addPassword)).toBeVisible();
  for (const name of [t.unlinkGitHub, t.linkGitHub, t.turnOn])
    await expect.element(button(name)).not.toBeInTheDocument();
  expect(container.textContent).toContain(t.gitHubLast);
  expect((await axe.run(container)).violations).toEqual([]);
});

test("the owner sees no GitHub, and no way to turn 2FA off", async () => {
  const { container } = await show({ isOwner: true, methods: { ...BOTH, hasTwoFactor: true } });
  await expect.element(button(t.changePassword)).toBeVisible();
  for (const name of [t.unlinkGitHub, t.turnOff])
    await expect.element(button(name)).not.toBeInTheDocument();
  expect(container.textContent).toContain(t.twoFactorOwner);
});

test("without keys for GitHub, there is nothing to link", async () => {
  await show({ canLinkGitHub: false, methods: { ...BOTH, hasGitHub: false } });
  await expect.element(button(t.linkGitHub)).not.toBeInTheDocument();
});

test("a refusal by GitHub is explained, whatever the address says", async () => {
  await show({ error: "email_does_not_match" });
  await expect.element(page.getByRole("alert")).toHaveTextContent(t.gitHubOtherEmail);
});

test("an unlinking that needs a new sign-in says so", async () => {
  server.unlinkGitHub.mockResolvedValue({ ok: false, message: "errors.sign_in_again" });
  await show();
  await button(t.unlinkGitHub).click();
  await expect.element(page.getByRole("alert")).toHaveTextContent(en.errors.sign_in_again);
  server.unlinkGitHub.mockResolvedValue({ ok: true });
  await button(t.unlinkGitHub).click();
  await vi.waitFor(() => {
    expect(router.refresh).toHaveBeenCalledOnce();
  });
  await expect.element(page.getByRole("heading", { name: t.signIn })).toHaveFocus();
});

test("a password form says when the session ended, or a password is there already", async () => {
  const refuseWith = (status: number, code?: string) =>
    network.fetch.mockImplementation(() => Promise.resolve(Response.json({ code }, { status })));
  await show({ methods: { ...BOTH, hasPassword: false } });
  await button(t.addPassword).click();
  await userEvent.type(page.getByLabelText(en.signIn.newPassword), "another-horse-battery");
  for (const [status, code, text] of [
    [401, undefined, en.signIn.signInAgain],
    [403, "SIGN_IN_AGAIN", en.signIn.signInAgain],
    [400, "PASSWORD_ALREADY_SET", en.signIn.passwordAlreadySet],
  ] as const) {
    refuseWith(status, code);
    await button(en.signIn.savePassword).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(text);
  }
  network.fetch.mockReset();
});

test("signing in with a GitHub account that isn't linked says how to link it", async () => {
  await render(
    <NextIntlClientProvider locale="en" messages={{ signIn: en.signIn }}>
      <GitHubButton from="/sign-in" error="account_not_linked" />
    </NextIntlClientProvider>,
  );
  await expect.element(page.getByRole("alert")).toHaveTextContent(en.signIn.gitHubNotLinked);
});

test("a form opens in place on its first field, and Cancel gives the focus back", async () => {
  const { container } = await show();
  await button(t.changePassword).click();
  await expect.element(page.getByLabelText(t.currentPassword)).toHaveFocus();
  expect((await axe.run(container)).violations).toEqual([]);
  await button(t.cancel).click();
  await expect.element(button(t.changePassword)).toHaveFocus();
});

test("deleting asks for the email first, and shows why it was refused", async () => {
  server.deleteAccount.mockResolvedValue({ ok: false, message: "errors.wrong_email" });
  await show();
  await button(t.delete).click();
  await button(t.deleteConfirm).click();
  expect(server.deleteAccount, "without an email").not.toHaveBeenCalled();
  await userEvent.type(page.getByLabelText(t.typeEmail), "someone@example.com");
  await button(t.deleteConfirm).click();
  await expect.element(page.getByRole("alert")).toHaveTextContent(en.errors.wrong_email);
  expect(server.deleteAccount).toHaveBeenCalledWith({ email: "someone@example.com" });
});
