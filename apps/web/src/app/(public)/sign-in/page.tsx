import { redirect } from "next/navigation";
import { SetUpTwoFactor } from "@/features/sign-in/components/set-up-two-factor";
import { SignInForm } from "@/features/sign-in/components/sign-in-form";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { signInMessages } from "@/features/sign-in/messages";
import { getCurrentSignInState } from "@/server/auth/get-auth";
import { getLocale } from "@/server/locale";

export default async function SignInPage() {
  const [{ status }, locale] = await Promise.all([getCurrentSignInState(), getLocale()]);
  if (status === "signed-in") redirect("/jobs");

  const messages = signInMessages[locale];
  if (status === "must-set-up-2fa") {
    return (
      <main lang={locale}>
        <h1>{messages.setUpTitle}</h1>
        <SetUpTwoFactor messages={messages} />
        <SignOutButton messages={messages} />
      </main>
    );
  }
  return (
    <main lang={locale}>
      <h1>{messages.signIn}</h1>
      <SignInForm messages={messages} />
    </main>
  );
}
