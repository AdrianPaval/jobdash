import "server-only";
import { isFresh, isOwner, systemClock } from "@jobdash/core";
import type { BetterAuthPlugin, GenericEndpointContext } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
  sensitiveSessionMiddleware,
} from "better-auth/api";
import { z } from "zod";

/** A new password may be there because someone else knew the old one, so only this browser stays. */
async function endOtherSessions(ctx: GenericEndpointContext) {
  const current = await getSessionFromCtx(ctx);
  if (!current) return;
  await ctx.context.adapter.deleteMany({
    model: "session",
    where: [
      { field: "userId", value: current.user.id },
      { field: "token", operator: "ne", value: current.session.token },
    ],
  });
}

/** A new way into an account needs a recent sign-in, or an unattended browser would be enough (ADR 0021). */
function requireFresh({ createdAt }: { createdAt: Date }) {
  if (!isFresh({ signedInAt: createdAt }, systemClock))
    throw new APIError("FORBIDDEN", {
      code: "SIGN_IN_AGAIN",
      message: "Sign in again to do this.",
    });
}

/** What the Account page adds to Better Auth's own endpoints (ADR 0021). */
export function accountCare() {
  return {
    id: "jobdash-account-care",
    endpoints: {
      /** For someone who joined with GitHub, so there is no old password to ask for. */
      setFirstPassword: createAuthEndpoint(
        "/set-password",
        {
          method: "POST",
          body: z.object({ newPassword: z.string() }),
          use: [sensitiveSessionMiddleware],
        },
        async (ctx) => {
          const { user, session } = ctx.context.session;
          requireFresh(session);
          const { password, internalAdapter } = ctx.context;
          const { length } = ctx.body.newPassword;
          if (length < password.config.minPasswordLength)
            throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_SHORT", message: "Too short" });
          if (length > password.config.maxPasswordLength)
            throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_LONG", message: "Too long" });
          if (await internalAdapter.findCredentialAccount(user.id))
            throw new APIError("BAD_REQUEST", {
              code: "PASSWORD_ALREADY_SET",
              message: "This account has a password.",
            });
          // Two at once: the database allows one password per user, so the second fails.
          await internalAdapter.linkAccount({
            userId: user.id,
            providerId: "credential",
            accountId: user.id,
            password: await password.hash(ctx.body.newPassword),
          });
          await endOtherSessions(ctx);
          return ctx.json({ status: true });
        },
      ),
    },
    hooks: {
      before: [
        {
          // Better Auth would replace this session too. Ours are ended below, and the owner's new one
          // would be refused for lack of a code.
          matcher: ({ path }) => path === "/change-password",
          handler: createAuthMiddleware((ctx) =>
            Promise.resolve({
              context: { body: { ...(ctx.body as object), revokeOtherSessions: false } },
            }),
          ),
        },
        {
          // The owner can't sign in with GitHub, so a link would only be one more thing to steal.
          matcher: ({ path }) => path === "/link-social",
          handler: createAuthMiddleware(async (ctx) => {
            const current = await getSessionFromCtx(ctx);
            if (!current) return; // Better Auth refuses it
            if (isOwner(current.user))
              throw new APIError("FORBIDDEN", { message: "The owner signs in with a password." });
            requireFresh(current.session);
          }),
        },
      ],
      after: [
        {
          matcher: ({ path }) => path === "/change-password",
          handler: createAuthMiddleware(async (ctx) => {
            if (!(ctx.context.returned instanceof Error)) await endOtherSessions(ctx);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
