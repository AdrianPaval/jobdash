import { getEnv } from "@/env";
import { getCore } from "@/server/get-core";

export const dynamic = "force-dynamic";

/** Reads the database and the file store once. Anything missing throws, so the answer is a 500. */
export async function GET() {
  const { APP_ENV, FILES } = getEnv();
  const [{ database }] = await Promise.all([
    getCore().system().health(),
    FILES.head("health-check"),
  ]);
  return Response.json({ environment: APP_ENV, database, files: "ok" });
}
