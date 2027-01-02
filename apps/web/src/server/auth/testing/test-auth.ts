import { readdirSync, readFileSync } from "node:fs";
import { createCore, noModels, randomIds, systemClock } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import { getPlatformProxy } from "wrangler";
import { createAuth } from "../create-auth";
import { handleAuthRequest } from "../handle-auth-request";

const MIGRATIONS = "packages/db/migrations";
const ORIGIN = "http://localhost:3000";
const SECRET = "a-secret-used-only-by-the-tests-0123456789";

/** An empty, migrated local D1 and an auth instance on it. In memory, unless given a folder. */
export async function startAuth(folder?: string) {
  const proxy = await getPlatformProxy<{ DB: D1Database; FILES: R2Bucket }>({
    configPath: "apps/web/wrangler.jsonc",
    persist: folder ? { path: `${folder}/v3` } : false,
  });
  const { DB, FILES } = proxy.env;
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    const statements = readFileSync(`${MIGRATIONS}/${file}`, "utf8").split(
      "--> statement-breakpoint",
    );
    await DB.batch(statements.map((statement) => DB.prepare(statement)));
  }
  const db = createDb(DB);
  const deps = { db, files: FILES, clock: systemClock, ids: randomIds, models: noModels };
  const core = createCore(deps);
  const visitor = core.visitor();
  const auth = createAuth({
    db,
    visitor,
    baseURL: ORIGIN,
    secret: SECRET,
    github: { clientId: "test-client", clientSecret: "test-secret" },
  });
  return {
    auth,
    DB,
    core,
    /** The one that `auth` uses, so that a test can break it. */
    visitor,
    deps,
    /** The bindings and variables of a local Worker, for code that reads them itself. */
    env: { DB, FILES, APP_ENV: "local", BETTER_AUTH_SECRET: SECRET },
    stop: () => proxy.dispose(),
  };
}

export type TestAuth = Awaited<ReturnType<typeof startAuth>>;
export type Browser = ReturnType<typeof browser>;

let visitors = 0;

/** One browser: keeps its cookies and has its own IP address, so rate limits don't mix. */
export function browser({ auth }: TestAuth) {
  const cookies = new Map<string, string>();
  const ip = `203.0.113.${++visitors}`;
  const headers = () =>
    new Headers({
      origin: ORIGIN,
      host: "localhost:3000",
      "cf-connecting-ip": ip,
      cookie: [...cookies].map((pair) => pair.join("=")).join("; "),
    });
  async function send(method: "GET" | "POST", path: string, body?: object) {
    const init: RequestInit = { method, headers: headers() };
    if (body) {
      (init.headers as Headers).set("content-type", "application/json");
      init.body = JSON.stringify(body);
    }
    const response = await handleAuthRequest(auth, new Request(`${ORIGIN}/api/auth${path}`, init));
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const name = pair.slice(0, pair.indexOf("="));
      if (/max-age=0/i.test(line)) cookies.delete(name);
      else cookies.set(name, pair.slice(name.length + 1));
    }
    const text = await response.text();
    return { status: response.status, text, location: response.headers.get("location") };
  }
  return {
    headers,
    get: (path: string) => send("GET", path),
    post: (path: string, body: object = {}) => send("POST", path, body),
  };
}
