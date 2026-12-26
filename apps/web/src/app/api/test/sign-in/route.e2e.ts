import { roleSchema } from "@jobdash/core";
import { makeUser } from "@jobdash/core/testing";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { testUtils } from "better-auth/plugins";
import { z } from "zod";
import { getEnv } from "@/env";
import { getDeps } from "@/server/get-deps";

const bodySchema = z.object({ role: roleSchema });

/**
 * Signs the browser in as a new user with this role, without a password or a code. It skips every
 * sign-in rule, so it exists only in a build made with `E2E=1`, and answers only a local Worker.
 */
export async function POST(request: Request) {
  const { APP_ENV, BETTER_AUTH_SECRET: secret } = getEnv();
  if (APP_ENV !== "local") return new Response("jobdash-test-only", { status: 404 });
  const { role } = bodySchema.parse(await request.json());
  const deps = getDeps();
  const { id: userId } = await makeUser(deps, { role });

  // A separate instance: `testUtils` can sign in as anyone. The real one has our session rules.
  const auth = betterAuth({
    secret,
    baseURL: new URL(request.url).origin,
    database: drizzleAdapter(deps.db, { provider: "sqlite" }),
    session: { additionalFields: { twoFactorPassed: { type: "boolean", required: false } } },
    plugins: [testUtils()],
    telemetry: { enabled: false },
  });
  const { test } = await auth.$context;
  const { cookies } = await test.login({ userId, session: { twoFactorPassed: true } });
  const headers = new Headers();
  for (const { name, value } of cookies)
    headers.append("Set-Cookie", `${name}=${value}; Path=/; HttpOnly; SameSite=Lax`);
  return new Response(null, { status: 204, headers });
}
