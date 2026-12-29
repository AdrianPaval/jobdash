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
  | "gitHubFailed";

/** The reason a request failed. `refused` is what a 400 or 401 means on this form. */
export function errorReason({ status }: { status: number }, refused: ErrorReason): ErrorReason {
  if (status === 429) return "tooMany";
  return status === 400 || status === 401 ? refused : "failed";
}

/** What Better Auth and our invite rules call a refusal, on the sign-up form and on the way back from GitHub. */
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
]);
export const reasonOfCode = (code: unknown) => REASONS.get(code);
