import "server-only";
import { isOwner } from "@jobdash/core";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { describeError, logSafely } from "./safe-log";

const DAY_MS = 24 * 60 * 60 * 1000;
const OWNER_SESSION_MS = 12 * 60 * 60 * 1000;

const CODE_PATHS = ["/two-factor/verify-totp", "/two-factor/verify-backup-code"];
/** Better Auth asks for the code only after a password, so the owner can't sign in another way. */
const OWNER_SIGN_IN_PATHS = ["/sign-in/email", ...CODE_PATHS];

/** All the owner can do with a session that hasn't passed the code. */
const BEFORE_CODE_PATHS = ["/get-session", "/sign-out", "/sign-in/email"];
/** And these, only while 2FA isn't set up yet. */
const SET_UP_PATHS = ["/two-factor/enable", "/two-factor/verify-totp"];

type SignedIn = { user: { id: string; lastActiveAt?: Date | null } };
type StoredUser = { role?: string; banned?: boolean | null; banExpires?: Date | null };

const isBanned = ({ banned, banExpires }: StoredUser) =>
  banned === true && (!banExpires || banExpires.getTime() > Date.now());

/** The answer Better Auth gives for a wrong password and an unknown email. */
const signInRefused = () =>
  new APIError("UNAUTHORIZED", {
    message: "Invalid email or password",
    code: "INVALID_EMAIL_OR_PASSWORD",
  });

/**
 * The session rules of ADR 0021 that Better Auth doesn't have. List this before the admin plugin,
 * which would answer a banned user differently. Times come from the system clock, as in Better Auth.
 */
export function sessionRules() {
  return {
    id: "jobdash-session-rules",
    init: () => ({
      options: {
        databaseHooks: {
          session: {
            create: {
              async before(session, ctx) {
                const user = (await ctx?.context.internalAdapter.findUserById(session.userId)) as
                  StoredUser | null | undefined;
                const path = ctx?.path ?? "";
                if (!user || isBanned(user)) throw signInRefused();
                if (isOwner(user) && !OWNER_SIGN_IN_PATHS.includes(path)) throw signInRefused();
                return {
                  data: {
                    twoFactorPassed: CODE_PATHS.includes(path),
                    ...(isOwner(user) && { expiresAt: new Date(Date.now() + OWNER_SESSION_MS) }),
                  },
                };
              },
            },
            update: {
              // Keeps the owner's session from being extended. Returning false would sign them out.
              before(changes, ctx) {
                const current = ctx?.context.session;
                if (!current || !changes.expiresAt || !isOwner(current.user))
                  return Promise.resolve();
                return Promise.resolve({ data: { expiresAt: current.session.expiresAt } });
              },
            },
          },
        },
      },
    }),
    hooks: {
      after: [
        {
          // Every page and action asks who is signed in here, so this is where activity shows. Not at
          // sign-in: a password alone makes a session too, before the code.
          matcher: ({ path }) => path === "/get-session",
          handler: createAuthMiddleware(async (ctx) => {
            const { user } = (ctx.context.returned as Partial<SignedIn> | null) ?? {};
            if (!user) return;
            if (user.lastActiveAt && Date.now() - user.lastActiveAt.getTime() < DAY_MS) return;
            await ctx.context.internalAdapter
              .updateUser(user.id, { lastActiveAt: new Date() })
              .catch((error: unknown) => {
                logSafely("error", describeError(error)); // no reason to sign anyone out
              });
          }),
        },
      ],
      before: [
        {
          // Pages check this too, but Better Auth's own endpoints would accept the password alone.
          matcher: ({ path }) => !BEFORE_CODE_PATHS.includes(path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const current = await getSessionFromCtx(ctx);
            if (!current || !isOwner(current.user) || current.session.twoFactorPassed) return;
            if (!current.user.twoFactorEnabled && SET_UP_PATHS.includes(ctx.path)) return;
            throw new APIError("FORBIDDEN", { message: "Sign in with a code first." });
          }),
        },
        {
          matcher: ({ path }) => CODE_PATHS.includes(path ?? ""),
          handler: createAuthMiddleware((ctx) => {
            if ((ctx.body as { trustDevice?: unknown } | undefined)?.trustDevice)
              throw new APIError("BAD_REQUEST", { message: "Every sign-in needs a code." });
            return Promise.resolve();
          }),
        },
        {
          matcher: ({ path }) => path === "/two-factor/disable",
          handler: createAuthMiddleware(async (ctx) => {
            const current = await getSessionFromCtx(ctx);
            if (current && isOwner(current.user))
              throw new APIError("FORBIDDEN", { message: "The owner needs 2FA." });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
