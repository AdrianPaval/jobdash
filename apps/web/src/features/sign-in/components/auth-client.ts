import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";
import type { Messages } from "../messages";

export const authClient = createAuthClient({ plugins: [twoFactorClient()] });

type Failure = { status: number };

/** The message for a failed request. `refused` is what a 400 or 401 means on this form. */
export function errorMessage({ status }: Failure, messages: Messages, refused: string) {
  if (status === 429) return messages.tooMany;
  return status === 400 || status === 401 ? refused : messages.failed;
}
