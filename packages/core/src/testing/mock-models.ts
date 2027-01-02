import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { Models } from "../ai/index";

/** What the made-up model answers: an object, a text that is no JSON, or a refusal with this HTTP status. */
export type MockAnswer = { object: unknown } | { text: string } | { status: number } | "no answer";

const USAGE = { input: 1000, output: 200 };

/**
 * Models that answer from a list, in order, each time with the same tokens. `calls` counts how often one
 * was asked: nothing here reaches a provider.
 */
export function mockModels(answers: MockAnswer[], tokens = USAGE) {
  const prompts: string[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: (options) => {
      const answer = answers[prompts.length];
      prompts.push(JSON.stringify(options.prompt));
      if (!answer || answer === "no answer") throw new TypeError("The connection was lost");
      if ("status" in answer)
        throw new APICallError({
          ...{ message: "Refused", url: "https://ai.example", requestBodyValues: {} },
          statusCode: answer.status,
        });
      return Promise.resolve({
        content: [
          { type: "text", text: "text" in answer ? answer.text : JSON.stringify(answer.object) },
        ],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            ...{ total: tokens.input, noCache: tokens.input },
            ...{ cacheRead: undefined, cacheWrite: undefined },
          },
          outputTokens: { total: tokens.output, text: tokens.output, reasoning: undefined },
        },
        warnings: [],
      });
    },
  });
  return { models: (() => model) satisfies Models, prompts };
}
