import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { ingestPayloadSchema, type IngestPayload } from "@jobdash/core/schemas";
import { runAiCheck } from "./ai-check/run-ai-check";
import { parseEnv } from "./env";

export class IngestWorkflow extends WorkflowEntrypoint<Env, IngestPayload> {
  override async run(event: WorkflowEvent<IngestPayload>, step: WorkflowStep) {
    const { APP_ENV } = parseEnv(this.env);
    const payload = ingestPayloadSchema.parse(event.payload);
    if (payload.kind === "ai-check") return runAiCheck(this.env, step, payload);
    // Empty on purpose: the first real source replaces it.
    return step.do("start", () => Promise.resolve({ kind: payload.kind, environment: APP_ENV }));
  }
}
