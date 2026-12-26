/**
 * Creates the owner, the only account that doesn't come from an invite (ADR 0021):
 * `pnpm db:bootstrap-owner --env <local|preview|prod>`. Asks for the email and password; when it
 * isn't run in a terminal, reads them from the first two lines of its input.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";

const USAGE = "Usage: pnpm db:bootstrap-owner --env <local|preview|prod>";
const TARGETS: Record<string, string[]> = {
  local: ["--local", "-c", "apps/web/wrangler.jsonc"],
  preview: ["--remote", "-c", "apps/ingest/wrangler.jsonc", "--env", "preview"],
  prod: ["--remote", "-c", "apps/web/wrangler.jsonc"],
};

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values: options } = parseArgs({
  options: { env: { type: "string" }, "persist-to": { type: "string" } },
});
const target = TARGETS[options.env ?? ""] ?? stop(USAGE);
if (options.env === "local")
  target.push("--persist-to", options["persist-to"] ?? ".wrangler/state");

const resultSchema = z.array(
  z.object({ results: z.array(z.record(z.string(), z.unknown())).optional() }),
);

/** Runs `wrangler d1 execute` and returns the rows of the last statement. */
function execute(...args: string[]): Record<string, unknown>[] {
  const { status, stdout } = spawnSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", ...target, "--json", ...args],
    { encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  // Wrangler's own message can hold the account's email or the query, so it isn't repeated.
  if (status !== 0)
    stop(
      `The ${options.env} database refused. Is it migrated, are you logged in to Wrangler, and is the email still unused?`,
    );
  const batches = resultSchema.parse(JSON.parse(stdout.slice(stdout.indexOf("["))));
  return batches.at(-1)?.results ?? [];
}

const findOwner = () => execute("--command", "SELECT id FROM user WHERE role = 'admin'")[0]?.id;

async function askInTerminal() {
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) process.stdout.write(chunk as Buffer);
      done();
    },
  });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  const askHidden = async (question: string) => {
    process.stdout.write(question);
    hidden = true;
    const answer = await prompt.question("");
    hidden = false;
    process.stdout.write("\n");
    return answer;
  };
  const email = await prompt.question("Email: ");
  const password = await askHidden("Password (hidden, at least 12 characters): ");
  if ((await askHidden("The same password again: ")) !== password)
    stop("The two passwords differ. Nothing was created.");
  prompt.close();
  return { email, password };
}

async function readInput() {
  const [email = "", password = ""] = (await text(process.stdin)).split(/\r?\n/);
  return { email, password };
}

const REFUSED = `The ${options.env} database already has an owner. Nothing was changed.`;
if (findOwner()) stop(REFUSED);

const answers = process.stdin.isTTY ? await askInTerminal() : await readInput();
const email = answers.email.trim().toLowerCase(); // Better Auth looks emails up in lower case
// The same check as sign-in's. It allows an apostrophe, which would end the SQL text.
if (!z.email().safeParse(email).success || email.includes("'"))
  stop("That isn't an email address.");
if (answers.password.length < 12 || answers.password.length > 128)
  stop("The password needs 12 to 128 characters.");

const id = randomBytes(16).toString("hex");
const hash = await hashPassword(answers.password);
const now = Date.now();
// Two owners can't appear even if this runs twice at once: the inserts look again.
// `email_verified` stays 0, so a GitHub account with this email can't link itself.
const sql = `
INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at)
SELECT '${id}', 'Owner', '${email}', 0, 'admin', ${now}, ${now}
WHERE NOT EXISTS (SELECT 1 FROM user WHERE role = 'admin');
INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
SELECT '${randomBytes(16).toString("hex")}', id, 'credential', id, '${hash}', ${now}, ${now}
FROM user WHERE id = '${id}';
`;
// Through a file: a command line can be read by other programs.
const folder = mkdtempSync(join(tmpdir(), "jobdash-owner-"));
process.on("exit", () => {
  rmSync(folder, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
const file = join(folder, "owner.sql");
writeFileSync(file, sql, { mode: 0o600 });
execute("--yes", "--file", file);

if (findOwner() !== id) stop(REFUSED);
console.log(`The ${options.env} owner exists. Sign in to set up two-factor authentication.`);
