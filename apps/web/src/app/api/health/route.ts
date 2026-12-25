import { getEnv } from "@/env";
import { getCore } from "@/server/get-core";

export const dynamic = "force-dynamic";

/** Anything missing throws, so the answer is a 500. */
export async function GET() {
  const health = await getCore().system().health();
  return Response.json({ environment: getEnv().APP_ENV, ...health });
}
