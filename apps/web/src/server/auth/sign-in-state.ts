import "server-only";
import type { Auth } from "./create-auth";
import { describeError } from "./safe-log";
import { isOwner } from "./session-rules";

/**
 * Who a request is signed in as. Pages use it to decide what to show; ADR 0021's check on the data
 * itself arrives with `core.as(actor)`.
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
  if (isOwner(user) && !session.twoFactorPassed) {
    // With 2FA set up, a session without it dates from before: they must sign in again.
    return { status: user.twoFactorEnabled ? "signed-out" : "must-set-up-2fa" } as const;
  }
  return {
    status: "signed-in",
    user: { id: user.id, name: user.name, role: user.role },
  } as const;
}
