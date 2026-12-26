import "server-only";
import { roleSchema, type Actor } from "@jobdash/core";
import type { Auth } from "./create-auth";
import { describeError } from "./safe-log";

/**
 * Who a request is signed in as. Pages use it to decide what to show; `core.as(actor)` checks the
 * capability again on the data itself.
 */
export async function getSignInState(auth: Auth, headers: Headers) {
  // A page can't renew the cookie, so it must not renew the session either.
  const found = await auth.api
    .getSession({ headers, query: { disableRefresh: true } })
    .catch((error: unknown) => {
      throw new Error(describeError(error)); // the original holds the session token
    });
  if (!found || found.user.banned) return { status: "signed-out" } as const;

  const { user, session } = found;
  const role = roleSchema.parse(user.role);
  const twoFactorPassed = session.twoFactorPassed === true;
  if (role === "admin" && !twoFactorPassed) {
    // With 2FA set up, a session without it dates from before: they must sign in again.
    return { status: user.twoFactorEnabled ? "signed-out" : "must-set-up-2fa" } as const;
  }
  const actor = { userId: user.id, role, twoFactorPassed, signedInAt: session.createdAt } as Actor;
  return { status: "signed-in", user: { id: user.id, name: user.name, role }, actor } as const;
}
