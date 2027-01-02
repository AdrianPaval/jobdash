import { z } from "zod";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { release, reserve, settle, type Payer, type Refusal } from "./ledger";
import { AI_MODELS, costOf, type AiModel, type Tokens } from "./models";

/**
 * One thing we ask AI for. It lives with its feature, next to its prompt (ADR 0022). Raise `version` with
 * every change to the instructions or the schema.
 */
export type AiTask<Schema extends z.ZodType = z.ZodType> = {
  /** Stands in the ledger, such as `skills.extract`. */
  name: string;
  version: number;
  model: AiModel;
  instructions: string;
  schema: Schema;
  maxOutputTokens: number;
};

type Failure = Refusal | "invalid_output" | "provider_down";

/** A word is rarely shorter than this, in English and Italian, so the reservation is rarely too small. */
const CHARACTERS_PER_TOKEN = 3;

/** The most a call can cost: its input by length, and an output as long as it may be. */
export function estimateTokens(task: AiTask, prompt: string): Tokens {
  const characters =
    task.instructions.length + JSON.stringify(z.toJSONSchema(task.schema)).length + prompt.length;
  return {
    input: Math.ceil(characters / CHARACTERS_PER_TOKEN),
    output: task.maxOutputTokens,
  };
}

/** The provider said no before it did any work. Any other failure may have been billed. */
const isUnbilled = (status: number | undefined) =>
  status !== undefined &&
  ((status >= 400 && status < 500 && status !== 408) || [503, 529].includes(status));

/**
 * The only way to an AI answer, for the app's own work and for users: no call is made unless the ledger has
 * room for it, and every attempt is settled or released (ADR 0007). An answer that doesn't fit the schema
 * is asked for once more. We do the retrying, and not the AI SDK, so that each attempt has its own row.
 */
export async function generate<Schema extends z.ZodType>(
  deps: Deps,
  payer: Payer,
  task: AiTask<Schema>,
  prompt: string,
): Promise<Result<z.output<Schema>, Failure>> {
  const { APICallError, generateText, NoObjectGeneratedError, Output } = await import("ai");
  const model = deps.models(task.model);
  const costMicros = costOf(task.model, estimateTokens(task, prompt));
  for (let attempt = 1; attempt <= 2; attempt++) {
    const id = deps.ids.new();
    const reserved = await reserve(deps, {
      ...{ id, payer, costMicros },
      ...{ task: task.name, model: task.model },
    });
    if (!reserved.ok) return reserved;
    const settleWith = (
      usage: { inputTokens?: number | undefined; outputTokens?: number | undefined } | undefined,
    ) => {
      const { inputTokens: input, outputTokens: output } = usage ?? {};
      const isKnown = input !== undefined && output !== undefined;
      return settle(deps, id, isKnown ? { model: task.model, tokens: { input, output } } : null);
    };
    try {
      const result = await generateText({
        model,
        instructions: task.instructions,
        prompt,
        output: Output.object({ schema: task.schema }),
        maxOutputTokens: task.maxOutputTokens,
        maxRetries: 0,
        providerOptions: AI_MODELS[task.model].options,
      });
      await settleWith(result.usage);
      // Cut off at the limit, or stopped by the provider: there is no whole answer.
      if (result.finishReason !== "stop") continue;
      return ok(result.output as z.output<Schema>);
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        await settleWith(error.usage);
        continue;
      }
      const status = APICallError.isInstance(error) ? error.statusCode : undefined;
      await (isUnbilled(status) ? release(deps, id) : settle(deps, id, null));
      // Only its kind: the error itself can hold the prompt.
      console.error(
        `${task.name} failed: ${error instanceof Error ? error.name : "unknown"} ${status ?? ""}`,
      );
      return fail("provider_down");
    }
  }
  return fail("invalid_output");
}
