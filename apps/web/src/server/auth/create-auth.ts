import "server-only";
import { roleOptions } from "@jobdash/core";
import type { Db } from "@jobdash/db/client";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, twoFactor } from "better-auth/plugins";
import { APP_NAME } from "../../brand";
import { logSafely } from "./safe-log";
import { sessionRules } from "./session-rules";

export type AuthDeps = {
  db: Db;
  secret: string;
  baseURL: NonNullable<BetterAuthOptions["baseURL"]>;
  /** Only the tests pass it: GitHub sign-in arrives with issue 1.10. */
  github?: { clientId: string; clientSecret: string };
};

const DAY = 24 * 60 * 60; // in seconds

/** Invites arrive with issue 1.10. Until then nobody can create an account. */
function refuseSignUp(): never {
  throw new APIError("FORBIDDEN", {
    code: "INVITE_REQUIRED",
    message: "You need an invite to create an account.",
  });
}

export function createAuth({ db, secret, baseURL, github }: AuthDeps) {
  const adminPlugin = admin(roleOptions);
  return betterAuth({
    appName: APP_NAME, // the name authenticator apps show
    secret,
    baseURL,
    database: drizzleAdapter(db, { provider: "sqlite" }),
    emailAndPassword: { enabled: true },
    socialProviders: github ? { github: { ...github, disableImplicitSignUp: true } } : {},
    session: {
      expiresIn: 7 * DAY,
      updateAge: DAY,
      additionalFields: { twoFactorPassed: { type: "boolean", required: false, input: false } },
    },
    plugins: [sessionRules(), adminPlugin, twoFactor()],
    // Several of these can create an owner or read a user's data, and none checks the second factor.
    // Our own server code can still call them.
    disabledPaths: [
      ...Object.values(adminPlugin.endpoints).map(({ path }) => path),
      // These open with the account page (issue 1.12). The first would replace the owner's session
      // without a code; the second needs no password in the first day of a session.
      "/change-password",
      "/delete-user",
      "/delete-user/callback",
    ],
    user: { deleteUser: { enabled: true } },
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
    logger: { log: logSafely },
    onAPIError: { throw: true }, // `handleAuthRequest` logs them; Better Auth would print them whole
    hooks: {
      // Refused here too, or an email that has an account would get a different answer.
      before: createAuthMiddleware((ctx) => {
        if (ctx.path === "/sign-up/email") refuseSignUp();
        return Promise.resolve();
      }),
    },
    databaseHooks: {
      user: {
        create: { before: refuseSignUp },
        delete: {
          // These rows hold the user's ID only inside `value`, so no foreign key removes them.
          async before(user, ctx) {
            const adapter = ctx?.context.adapter;
            const rows = await adapter?.findMany<{ identifier: string }>({
              model: "verification",
              where: [{ field: "value", operator: "contains", value: user.id }],
            });
            for (const { identifier } of rows ?? []) {
              // A sign-in waiting for its code also has a row that counts the attempts.
              for (const value of [identifier, `2fa-attempts-${identifier}`])
                await adapter?.deleteMany({
                  model: "verification",
                  where: [{ field: "identifier", value }],
                });
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
