import "server-only";
import { roleOptions, type Visitor } from "@jobdash/core";
import type { Db } from "@jobdash/db/client";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, twoFactor } from "better-auth/plugins";
import { APP_NAME } from "../../brand";
import { invites } from "./invites";
import { logSafely } from "./safe-log";
import { sessionRules } from "./session-rules";

export type AuthDeps = {
  db: Db;
  visitor: Visitor;
  secret: string;
  baseURL: NonNullable<BetterAuthOptions["baseURL"]>;
  /** Without it there is no GitHub sign-in, as on a computer that has no keys for it. */
  github: { clientId: string; clientSecret: string } | undefined;
};

const DAY = 24 * 60 * 60; // in seconds

export function createAuth({ db, visitor, secret, baseURL, github }: AuthDeps) {
  const adminPlugin = admin(roleOptions);
  return betterAuth({
    appName: APP_NAME, // the name authenticator apps show
    secret,
    baseURL,
    database: drizzleAdapter(db, { provider: "sqlite" }),
    // A new password ends every session, which may be someone else's.
    emailAndPassword: { enabled: true, revokeSessionsOnPasswordReset: true },
    socialProviders: github ? { github: { ...github, disableImplicitSignUp: true } } : {},
    account: { updateAccountOnSignIn: false }, // GitHub's keys aren't kept, so there is nothing to renew
    session: {
      expiresIn: 7 * DAY,
      updateAge: DAY,
      additionalFields: { twoFactorPassed: { type: "boolean", required: false, input: false } },
    },
    plugins: [sessionRules(), invites(visitor), adminPlugin, twoFactor()],
    // Several of these can create an owner or read a user's data, and none checks the second factor.
    // Our own server code can still call them.
    disabledPaths: [
      ...Object.values(adminPlugin.endpoints).map(({ path }) => path),
      // Accounts go through core's `purgeUser` only, which also clears what no foreign key reaches.
      "/delete-user",
      "/delete-user/callback",
      // Opens with the account page (issue 1.12). It would replace the owner's session without a code.
      "/change-password",
      // So do these: a GitHub account may join only through an invite until then.
      "/link-social",
      "/unlink-account",
      "/request-password-reset", // the owner makes the links (ADR 0021)
    ],
    user: {
      additionalFields: { lastActiveAt: { type: "date", required: false, input: false } },
    },
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
    logger: { log: logSafely },
    onAPIError: { throw: true }, // `handleAuthRequest` logs them; Better Auth would print them whole
  });
}

export type Auth = ReturnType<typeof createAuth>;
