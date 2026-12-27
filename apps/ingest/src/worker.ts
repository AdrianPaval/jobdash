export { IngestWorkflow } from "./workflow";

export default {
  fetch: () => new Response("Not found", { status: 404 }),
  /** The daily run. Its id is the time it was due, so a repeated cron event starts nothing new. */
  async scheduled({ scheduledTime }, env) {
    const id = `cron-${new Date(scheduledTime).toISOString().slice(0, 16).replaceAll(":", "-")}`;
    await env.INGEST.createBatch([{ id, params: { kind: "run", trigger: "cron" } }]);
  },
} satisfies ExportedHandler<Env>;
