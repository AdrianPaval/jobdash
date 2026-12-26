import { APP_NAME } from "@/brand";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { signInMessages } from "@/features/sign-in/messages";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getLocale } from "@/server/locale";

export default async function JobsPage() {
  const [user, locale] = await Promise.all([requireSignedIn(), getLocale()]);
  const messages = signInMessages[locale];
  return (
    <main lang={locale}>
      <h1>{APP_NAME}</h1>
      <p>
        {messages.signedInAs} {user.name}.
      </p>
      <p>{messages.jobsLater}</p>
      <SignOutButton messages={messages} />
    </main>
  );
}
