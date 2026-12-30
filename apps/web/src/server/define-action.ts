import "server-only";
import { can, isFresh, type Capability, type Core, type Result } from "@jobdash/core";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import type messages from "../../messages/en.json";
import { describeError } from "./auth/safe-log";
import { getActor } from "./get-actor";
import { getCore } from "./get-core";
import { getDeps } from "./get-deps";

/** Every code an action can fail with has a text in both languages. */
type ErrorCode = keyof (typeof messages)["errors"];

/** What the browser gets: the value, or the key of a message. Never an internal error. */
export type ActionResult<T> =
  { ok: true; value: T } | { ok: false; message: `errors.${ErrorCode}` };

/** The key of the message for a refusal. */
export type Refusal = Extract<ActionResult<unknown>, { ok: false }>["message"];

type Options<Input extends z.ZodType> = {
  capability: Capability;
  input: Input;
  /** Also needs a sign-in from the last 15 minutes. */
  fresh?: true;
};
type Handler<Input extends z.ZodType, T> = (
  core: ReturnType<Core["as"]>,
  input: z.output<Input>,
) => Promise<Result<T, ErrorCode>>;

const refuse = (code: ErrorCode) => ({ ok: false, message: `errors.${code}` }) as const;

/**
 * Builds a Server Function. Anyone can call one with any arguments, so each checks who is asking
 * and what they sent. Lint refuses a Server Function built any other way.
 */
export function defineAction<Input extends z.ZodType, T>(
  { capability, input, fresh }: Options<Input>,
  handler: Handler<Input, T>,
) {
  return async (raw: z.input<Input>): Promise<ActionResult<T>> => {
    try {
      const actor = await getActor();
      if (!actor || !can(actor.role, capability)) return refuse("not_found");
      if (fresh && !isFresh(actor, getDeps().clock)) return refuse("sign_in_again");
      const parsed = input.safeParse(raw);
      if (!parsed.success) return refuse("invalid_input");
      const result = await handler(getCore().as(actor), parsed.data);
      return result.ok ? result : refuse(result.error.code);
    } catch (error) {
      unstable_rethrow(error); // Next's redirect and not-found travel as errors
      console.error(`Action failed: ${describeError(error)}`);
      return refuse("unexpected");
    }
  };
}
