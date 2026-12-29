import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Visitor } from "@jobdash/core";
import type { BetterAuthPlugin, GenericEndpointContext } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware, getIP } from "better-auth/api";
import { z } from "zod";
import { displayCookie } from "../display-cookie";
import { describeError, logSafely } from "./safe-log";

const TICKET_LASTS_S = 30 * 60;

/** Every reason for a refusal. The sign-up page has a text for each. */
const REFUSALS = {
  invite_required: ["FORBIDDEN", "You need an invite to create an account."],
  invite_invalid: ["BAD_REQUEST", "This invite isn't valid."],
  invite_email_mismatch: ["BAD_REQUEST", "This invite is for another email address."],
  too_many: ["TOO_MANY_REQUESTS", "Too many attempts."],
} as const;

/** Always with a code: without one, GitHub's way back would show raw JSON. */
function refuse(reason: keyof typeof REFUSALS): never {
  const [status, message] = REFUSALS[reason];
  throw new APIError(status, { code: reason.toUpperCase(), message });
}

/** The invite ticket (ADR 0021): proof that this browser entered a code that works. */
const ticketCookie = (ctx: GenericEndpointContext) =>
  ctx.context.createAuthCookie("invite_ticket", { maxAge: TICKET_LASTS_S });

/** The invite that the visitor's ticket is for. Its end is inside, because a browser can keep a cookie. */
async function readTicket(ctx: GenericEndpointContext) {
  const ticket = await ctx.getSignedCookie(ticketCookie(ctx).name, ctx.context.secret);
  const [inviteId = "", endsAt] = (ticket || "").split("|");
  return Number(endsAt) > Date.now() ? inviteId : null;
}

/** The claims made while one request is answered. */
const claims = new AsyncLocalStorage<(() => Promise<void>)[]>();

/**
 * Answers a request, then settles the invite it claimed, if any: a sign-up can stop halfway in ways
 * that no hook of Better Auth hears about.
 */
export async function settlingClaims<T>(answer: () => Promise<T>): Promise<T> {
  const made: (() => Promise<void>)[] = [];
  try {
    return await claims.run(made, answer);
  } finally {
    for (const settle of made)
      await settle().catch((error: unknown) => {
        logSafely("error", describeError(error));
      });
  }
}

/** Nobody gets an account without an invite, whichever way they come (ADR 0021). */
export function invites(visitor: Visitor) {
  return {
    id: "jobdash-invites",
    endpoints: {
      /** Swaps a code for a ticket. The code is in the body, so no address or log holds it. */
      checkInvite: createAuthEndpoint(
        "/invite/check",
        { method: "POST", body: z.object({ code: z.string().max(200) }) },
        async (ctx) => {
          const address = (ctx.request && getIP(ctx.request, ctx.context.options)) ?? "unknown";
          const checked = await visitor.checkCode({ code: ctx.body.code, address });
          if (!checked.ok) return refuse(checked.error.code);
          const { inviteId, lang } = checked.value;
          const { name, attributes } = ticketCookie(ctx);
          const ticket = `${inviteId}|${Date.now() + TICKET_LASTS_S * 1000}`;
          await ctx.setSignedCookie(name, ticket, ctx.context.secret, attributes);
          ctx.setCookie("locale", lang, displayCookie(attributes.secure === true));
          return ctx.json({ lang });
        },
      ),
      /** For the sign-up page, which is of no use without a ticket. Our own code only. */
      hasInviteTicket: createAuthEndpoint(
        "/invite/ticket",
        { method: "GET", requireHeaders: true, metadata: { SERVER_ONLY: true } },
        async (ctx) => ctx.json({ isValid: (await readTicket(ctx)) !== null }),
      ),
    },
    hooks: {
      after: [
        {
          // One ticket, one account. A sign-up that failed keeps it, to try again.
          matcher: ({ path }) => path === "/sign-up/email" || path === "/callback/:id",
          handler: createAuthMiddleware((ctx) => {
            if (ctx.context.newSession) {
              const { name, attributes } = ticketCookie(ctx);
              ctx.setCookie(name, "", { ...attributes, maxAge: 0 });
            }
            return Promise.resolve();
          }),
        },
      ],
      before: [
        {
          // Before Better Auth looks at the email, or one that has an account would get another answer.
          matcher: ({ path }) => path === "/sign-up/email",
          handler: createAuthMiddleware(async (ctx) => {
            if (!(await readTicket(ctx))) refuse("invite_required");
          }),
        },
      ],
    },
    init: () => ({
      options: {
        databaseHooks: {
          user: {
            create: {
              async before(user, ctx) {
                const inviteId = ctx && (await readTicket(ctx));
                const made = claims.getStore();
                if (!inviteId || !made) return refuse("invite_required");
                const userId = crypto.randomUUID();
                // GitHub says whether an address is really theirs. A typed one can't be checked.
                const isTheirs = ctx.path === "/sign-up/email" || user.emailVerified;
                made.push(() => visitor.settle(userId));
                const claimed = await visitor.claim({
                  inviteId,
                  userId,
                  email: isTheirs ? user.email : "",
                });
                if (!claimed.ok) return refuse(claimed.error.code);
                return {
                  data: {
                    id: userId,
                    role: claimed.value.role, // whatever was asked for
                    name: user.name || user.email,
                    image: null,
                    lastActiveAt: new Date(),
                  },
                };
              },
              /** The user exists by now, so an error here would refuse a sign-up that worked (ADR 0023). */
              async after(user) {
                await visitor.seedSandbox(user.id).catch((error: unknown) => {
                  logSafely("error", describeError(error)); // the guest gets "Load demo data" instead
                });
              },
            },
          },
          account: {
            create: {
              // We only ask GitHub who someone is, so its keys to their account aren't kept.
              before: () =>
                Promise.resolve({
                  data: { accessToken: null, refreshToken: null, idToken: null, scope: null },
                }),
            },
          },
        },
      },
    }),
  } satisfies BetterAuthPlugin;
}
