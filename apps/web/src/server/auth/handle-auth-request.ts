import "server-only";
import type { Auth } from "./create-auth";
import { settlingClaims } from "./invites";
import { describeError, logSafely } from "./safe-log";

/** Answers a request to `/api/auth/*`, the only way in for a sign-up. An unexpected error is logged without the query's values. */
export async function handleAuthRequest(auth: Auth, request: Request): Promise<Response> {
  try {
    return await settlingClaims(() => auth.handler(request));
  } catch (error) {
    logSafely("error", describeError(error));
    return new Response(null, { status: 500 });
  }
}
