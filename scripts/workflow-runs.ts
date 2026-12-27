import { spawnSync } from "node:child_process";
import { z } from "zod";

/** Starts and follows runs of one deployed or local Workflow through Wrangler. */
export function workflowRuns(workflow: string, target: string[] = []) {
  function wrangler(...args: string[]): string {
    const { status, stdout } = spawnSync(
      process.execPath,
      ["node_modules/wrangler/bin/wrangler.js", "workflows", ...args, ...target],
      { encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
    );
    // Wrangler's own message can hold the account's details, and CI logs are public.
    if (status !== 0) throw new Error(`wrangler workflows ${args[0]} failed`);
    return stdout;
  }

  const instanceSchema = z.object({ status: z.string(), output: z.unknown().optional() });
  function describe(id: string) {
    const stdout = wrangler("instances", "describe", workflow, id, "--json");
    try {
      return instanceSchema.parse(JSON.parse(stdout.slice(stdout.indexOf("{"))));
    } catch {
      // The error would quote Wrangler's output.
      throw new Error("Wrangler's answer has changed shape");
    }
  }

  return {
    start: (id: string, payload: object) =>
      wrangler("trigger", workflow, JSON.stringify(payload), "--id", id),
    /** Waits for the end, or gives the state it is in when the time is up. */
    async waitFor(id: string, { pollMs, giveUpMs }: { pollMs: number; giveUpMs: number }) {
      const deadline = Date.now() + giveUpMs;
      let run = describe(id);
      while (!["complete", "errored", "terminated"].includes(run.status) && Date.now() < deadline) {
        await new Promise((done) => setTimeout(done, pollMs));
        run = describe(id);
      }
      return run;
    },
  };
}
