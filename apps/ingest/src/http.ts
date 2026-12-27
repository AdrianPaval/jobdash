import { NonRetryableError } from "cloudflare:workflows";
import type { Clock } from "@jobdash/core";
import { userAgent } from "./user-agent";

const TIMEOUT_MS = 30_000;
/** A site refuses (406) when none of these is what it calls its feed. */
const XML = "application/rss+xml, application/xml, text/xml";
const FIRST_WAIT_MS = 10_000;
/** A source that asks for more than this is left until the next run. */
const LONGEST_WAIT_MS = 15 * 60 * 1000;

/**
 * Everything that can go wrong with a source, as a code at the start of the error's message: the
 * Workflow keeps only the message of a failed step.
 */
const PROBLEM =
  /^(?:NonRetryableError: )?(http_\d{3}|budget_spent|no_answer|not_json|unexpected_answer|wrong_company)\b/;

/** The same question would get the same answer, so it isn't asked again (ADR 0019). */
export const asFinal = (error: unknown) =>
  problemOf(error) === "wrong_company" ? new NonRetryableError("wrong_company") : error;

/** The code to record for a failed source. Other errors may hold data, so they stay in the logs. */
export const problemOf = (error: unknown) =>
  PROBLEM.exec(error instanceof Error ? error.message : "")?.[1] ?? "unexpected";

/** How long the Workflow waits before it repeats a step: as long as the source asked, if it did. */
export function retryDelay({ ctx, error }: { ctx: { attempt: number }; error: Error }) {
  const asked = /retry after (\d+) ms/.exec(error.message)?.[1];
  return asked ? Number(asked) : FIRST_WAIT_MS * 2 ** (ctx.attempt - 1);
}

/** `Retry-After` is a number of seconds or a date. */
function retryAfterMs(response: Response, now: number) {
  const value = response.headers.get("Retry-After");
  if (!value) return null;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isNaN(ms) ? null : Math.max(0, Math.round(ms));
}

function failureOf(response: Response, now: number) {
  const { status } = response;
  const wait = retryAfterMs(response, now);
  const canPass = status === 408 || status === 429 || status >= 500;
  if (!canPass || (wait !== null && wait > LONGEST_WAIT_MS))
    return new NonRetryableError(`http_${status}`);
  return new Error(wait === null ? `http_${status}` : `http_${status}, retry after ${wait} ms`);
}

type Options = {
  clock: Clock;
  /** Named in the User-Agent, so a source can see who is asking. */
  appUrl: string;
  files: R2Bucket;
  /** Where the raw answer is kept, without its extension. The bucket deletes `raw/` after 14 days. */
  rawKey: string;
  /** Counts a request, or refuses it when the day's budget is spent. */
  takeRequest: () => Promise<boolean>;
  /** `fetch`, or the recorded answers outside production. */
  send: (url: string, init: RequestInit) => Promise<Response>;
};

/** The only way an adapter reaches its source, so none can skip these rules (ADR 0022). */
export function createHttp({ clock, appUrl, files, rawKey, takeRequest, send }: Options) {
  /** One answer as text, with a copy kept. */
  async function get(url: string, { accept, extension }: { accept: string; extension: string }) {
    if (!(await takeRequest())) throw new NonRetryableError("budget_spent");
    let response: Response;
    let body: string;
    try {
      response = await send(url, {
        headers: { Accept: accept, "User-Agent": userAgent(appUrl) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await response.text();
    } catch {
      throw new Error("no_answer");
    }
    if (!response.ok) throw failureOf(response, clock.now());
    const compressed = new Response(body).body?.pipeThrough(new CompressionStream("gzip"));
    // R2 needs to know the size up front, and a compressed stream doesn't.
    await files.put(`${rawKey}.${extension}.gz`, await new Response(compressed).arrayBuffer());
    return body;
  }

  return {
    async getJson(url: string): Promise<unknown> {
      const body = await get(url, { accept: "application/json", extension: "json" });
      try {
        return JSON.parse(body);
      } catch {
        throw new Error("not_json");
      }
    },
    getXml: (url: string) => get(url, { accept: XML, extension: "xml" }),
  };
}

export type Http = ReturnType<typeof createHttp>;
