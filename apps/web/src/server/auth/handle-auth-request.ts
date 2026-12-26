import "server-only";
import type { Auth } from "./create-auth";
import { describeError, logSafely } from "./safe-log";

/** Answers a request to `/api/auth/*`. An unexpected error is logged without the query's values. */
export async function handleAuthRequest(auth: Auth, request: Request): Promise<Response> {
  try {
    return await auth.handler(request);
  } catch (error) {
    logSafely("error", describeError(error));
    return new Response(null, { status: 500 });
  }
}
