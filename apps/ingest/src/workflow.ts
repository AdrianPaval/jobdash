import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { ingestPayloadSchema, type IngestPayload } from "@jobdash/core/schemas";
import { parseEnv } from "./env";
import { purgeSources, runIngest } from "./run-ingest";

export class IngestWorkflow extends WorkflowEntrypoint<Env, IngestPayload> {
  override async run(event: WorkflowEvent<IngestPayload>, step: WorkflowStep) {
    const env = parseEnv(this.env);
    const payload = ingestPayloadSchema.parse(event.payload);
    if (payload.kind === "ai-check") {
      // Loaded only when asked for: the AI SDKs are most of this Worker's code.
      const { runAiCheck } = await import("./ai-check/run-ai-check");
      return runAiCheck(this.env, step, payload);
    }
    if (payload.kind === "purge") return { purged: await purgeSources(env, step) };
    return runIngest(env, step, { instanceId: event.instanceId, trigger: payload.trigger });
  }
}
