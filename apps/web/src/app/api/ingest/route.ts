import { ingestPayloadSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { getEnv } from "@/env";

const runIdSchema = z.string().min(1).max(100);

/**
 * Starts the ingest Workflow, or reports on a run with `?id=`. It has no owner check yet, so it
 * answers 404 in production; previews are behind Cloudflare Access.
 */
function getWorkflow() {
  const { APP_ENV, INGEST } = getEnv();
  return APP_ENV === "production" ? null : INGEST;
}

const notFound = () => new Response("Not found", { status: 404 });

export async function POST() {
  const workflow = getWorkflow();
  if (!workflow) return notFound();
  const { id } = await workflow.create({ params: ingestPayloadSchema.parse({ kind: "run" }) });
  return Response.json({ id }, { status: 202 });
}

export async function GET(request: Request) {
  const workflow = getWorkflow();
  const id = runIdSchema.safeParse(new URL(request.url).searchParams.get("id"));
  if (!workflow || !id.success) return notFound();
  const { status, output } = await (await workflow.get(id.data)).status();
  return Response.json({ status, output });
}
