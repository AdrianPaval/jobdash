import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [twoFactorClient()] });

/** Why a form was refused. Each one is a message in the `signIn` group. */
export type ErrorReason = "wrongPassword" | "wrongCode" | "tooMany" | "failed";

/** The reason a request failed. `refused` is what a 400 or 401 means on this form. */
export function errorReason({ status }: { status: number }, refused: ErrorReason): ErrorReason {
  if (status === 429) return "tooMany";
  return status === 400 || status === 401 ? refused : "failed";
}
