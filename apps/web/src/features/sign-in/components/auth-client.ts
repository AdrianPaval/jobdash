import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [twoFactorClient()] });

/** The message for a failed request. `refused` is what a 400 or 401 means on this form. */
export function errorKey<Refused extends string>({ status }: { status: number }, refused: Refused) {
  if (status === 429) return "tooMany";
  return status === 400 || status === 401 ? refused : "failed";
}
