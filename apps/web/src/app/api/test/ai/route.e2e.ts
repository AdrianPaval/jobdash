import { createCore } from "@jobdash/core";
import { mockModels } from "@jobdash/core/testing";
import { z } from "zod";
import { getEnv } from "@/env";
import { getDeps } from "@/server/get-deps";

/**
 * Makes one AI call for the app itself, on a made-up model that always answers the same. It proves that the
 * AI SDK runs in the built app. It exists only in a build made with `E2E=1`, and answers only a local Worker.
 */
export async function POST() {
  if (getEnv().APP_ENV !== "local") return new Response("jobdash-test-only", { status: 404 });
  const { models } = mockModels([{ object: { skills: ["React"] } }], {
    input: 1_000_000,
    output: 100_000,
  });
  const answer = await createCore({ ...getDeps(), models })
    .system()
    .ai.generate(
      {
        ...{ name: "test.task", version: 1, model: "claude-haiku-5-5", maxOutputTokens: 1000 },
        instructions: "List the skills.",
        schema: z.object({ skills: z.array(z.string()) }),
      },
      "We use React.",
    );
  return Response.json(answer);
}
