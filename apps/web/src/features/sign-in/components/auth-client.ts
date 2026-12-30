import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [twoFactorClient()] });

/** Why a form was refused. Each one is a message in the `signIn` group. */
export type ErrorReason =
  | "wrongPassword"
  | "wrongCode"
  | "tooMany"
  | "failed"
  | "invalidInvite"
  | "emailMismatch"
  | "emailTaken"
  | "badPassword"
  | "badLink"
  | "noAccount"
  | "gitHubFailed"
  | "gitHubNotLinked"
  | "passwordAlreadySet"
  | "signInAgain";

/** The reason a request failed. `refused` is what a 400 or 401 means on this form. */
export function errorReason({ status }: { status: number }, refused: ErrorReason): ErrorReason {
  if (status === 429) return "tooMany";
  return status === 400 || status === 401 ? refused : "failed";
}

/** What Better Auth and our own rules call a refusal, in an answer or on the way back from GitHub. */
const REASONS = new Map<unknown, ErrorReason>([
  ["INVITE_REQUIRED", "invalidInvite"], // the ticket ran out
  ["INVITE_INVALID", "invalidInvite"],
  ["INVITE_EMAIL_MISMATCH", "emailMismatch"],
  ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "emailTaken"],
  ["account_not_linked", "emailTaken"],
  ["PASSWORD_TOO_SHORT", "badPassword"],
  ["PASSWORD_TOO_LONG", "badPassword"],
  ["INVALID_TOKEN", "badLink"],
  ["signup_disabled", "noAccount"],
  ["PASSWORD_ALREADY_SET", "passwordAlreadySet"],
  ["SIGN_IN_AGAIN", "signInAgain"],
]);
export const reasonOfCode = (code: unknown) => REASONS.get(code);

/** The reason a form for someone signed in failed. There, a 401 means that the session has ended. */
export function signedInReason(error: { status: number }): ErrorReason {
  if (error.status === 401) return "signInAgain";
  return reasonOfCode("code" in error && error.code) ?? errorReason(error, "wrongPassword");
}
