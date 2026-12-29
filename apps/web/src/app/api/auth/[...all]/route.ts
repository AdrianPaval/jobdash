import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getAuth } from "@/server/auth/get-auth";
import { handleAuthRequest } from "@/server/auth/handle-auth-request";

function handler(request: Request) {
  const answer = handleAuthRequest(getAuth(), request);
  // Someone who closes the tab halfway would stop a sign-up before it is settled.
  getCloudflareContext().ctx.waitUntil(answer);
  return answer;
}

export { handler as GET, handler as POST };
