import type { AI_PROVIDERS } from "@jobdash/db/schema/ai";
import type { LanguageModel } from "ai";

export type AiProvider = (typeof AI_PROVIDERS)[number];

type Options = Record<string, Record<string, string | boolean>>;
type ModelFacts = {
  provider: AiProvider;
  /** US dollars for a million tokens, which is also micros for one. A batch costs half. */
  price: { input: number; output: number };
  options: Options;
};

/**
 * Every model we may call, with its price. In code and not in the database, so that a new model or
 * price is a pull request (ADR 0027). Haiku's price is for prompts of up to 100,000 tokens.
 */
export const AI_MODELS = {
  "claude-haiku-5-5": {
    provider: "anthropic",
    price: { input: 0.1, output: 0.5 },
    options: { anthropic: { effort: "low" } },
  },
  "gpt-6-luna": {
    provider: "openai",
    price: { input: 0.1, output: 0.5 },
    // OpenAI would otherwise keep every answer (ADR 0027).
    options: { openai: { reasoningEffort: "none", store: false } },
  },
} as const satisfies Record<string, ModelFacts>;
export type AiModel = keyof typeof AI_MODELS;

const BATCH_SHARE = 0.5;

export type Tokens = { input: number; output: number };

/** What a call costs, in whole micros and rounded up. */
export function costOf(model: AiModel, { input, output }: Tokens, isBatch = false) {
  const { price } = AI_MODELS[model];
  return Math.ceil((input * price.input + output * price.output) * (isBatch ? BATCH_SHARE : 1));
}

/** Gives the model to call. Tests pass a mock. */
export type Models = (model: AiModel) => LanguageModel;

/** For whoever builds the core and makes no AI call. */
export const noModels: Models = (model) => {
  throw new Error(`There is no way to call ${model} here`);
};
