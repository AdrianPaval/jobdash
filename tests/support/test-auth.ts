import "./resolve-ts.ts";
import { readdirSync, readFileSync } from "node:fs";
import { getPlatformProxy } from "wrangler";

const MIGRATIONS = "packages/db/migrations";
const ORIGIN = "http://localhost:3000";

const { createAuth } = await import("../../apps/web/src/server/auth/create-auth.ts");
const { handleAuthRequest } = await import("../../apps/web/src/server/auth/handle-auth-request.ts");
const { createDb } = await import("../../packages/db/src/client.ts");

/** An empty, migrated local D1 and an auth instance on it. In memory, unless given a folder. */
export async function startAuth(folder?: string) {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: "apps/web/wrangler.jsonc",
    persist: folder ? { path: `${folder}/v3` } : false,
  });
  const { DB } = proxy.env;
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    const statements = readFileSync(`${MIGRATIONS}/${file}`, "utf8").split(
      "--> statement-breakpoint",
    );
    await DB.batch(statements.map((statement) => DB.prepare(statement)));
  }
  const auth = createAuth({
    db: createDb(DB),
    baseURL: ORIGIN,
    secret: "a-secret-used-only-by-the-tests-0123456789",
    github: { clientId: "test-client", clientSecret: "test-secret" },
  });
  return { auth, DB, stop: () => proxy.dispose() };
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
