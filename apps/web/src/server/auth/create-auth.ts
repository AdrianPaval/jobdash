import type { Db } from "@jobdash/db/client";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, twoFactor } from "better-auth/plugins";
import { APP_NAME } from "../../brand";
import { roleOptions } from "./roles";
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
    socialProviders: github ? { github } : {},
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
      // Opens with the account page (issue 1.12). It would replace the owner's session without a code.
      "/change-password",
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
            await ctx?.context.adapter.deleteMany({
              model: "verification",
              where: [{ field: "value", operator: "contains", value: user.id }],
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
