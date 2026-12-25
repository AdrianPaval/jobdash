import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { ingestPayloadSchema, type IngestPayload } from "@jobdash/core/schemas";
import { parseEnv } from "./env";

export class IngestWorkflow extends WorkflowEntrypoint<Env, IngestPayload> {
  override async run(event: WorkflowEvent<IngestPayload>, step: WorkflowStep) {
    const { APP_ENV } = parseEnv(this.env);
    const { kind } = ingestPayloadSchema.parse(event.payload);
    // Empty on purpose: the first real source replaces it.
    return step.do("start", () => Promise.resolve({ kind, environment: APP_ENV }));
  }
}
