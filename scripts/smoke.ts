/**
 * Read-only check of a deployed site: `pnpm smoke <url>`. Exits 1 if anything is wrong.
 *
 * SMOKE_ATTEMPTS and SMOKE_DELAY_MS allow for a new deploy that isn't live everywhere yet.
 * CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET let it through Cloudflare Access.
 */
/** Not `/`, which only redirects. */
const PATHS = ["/sign-in", "/api/health"];
/** Exists only in the build the journeys run on. */
const TEST_ONLY_PATH = "/api/test/sign-in";

/** Every header ADR 0015 requires, with what its value must contain. */
const REQUIRED_HEADERS: Record<string, RegExp[]> = {
  "content-security-policy": [
    /default-src 'self'(;|$)/,
    /script-src 'self' 'unsafe-inline'(;|$)/,
    /frame-ancestors 'none'/,
  ],
  "strict-transport-security": [/max-age=[1-9]\d{6,}/],
  "x-content-type-options": [/^nosniff$/],
  "referrer-policy": [/./],
  "permissions-policy": [/./],
  "x-robots-tag": [/\bnoindex\b/],
};

function accessHeaders(): Record<string, string> {
  const { CF_ACCESS_CLIENT_ID: id, CF_ACCESS_CLIENT_SECRET: secret } = process.env;
  return id && secret ? { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret } : {};
}

async function checkPath(base: string, path: string): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch(new URL(path, base), {
      headers: { "User-Agent": "jobdash-smoke/1.0", ...accessHeaders() },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return [`${path}: no answer`];
  }
  const expected = path === TEST_ONLY_PATH ? 404 : 200;
  if (response.status !== expected)
    return [`${path}: expected ${expected}, got ${response.status}`];
  if (expected === 404) return [];
  return Object.entries(REQUIRED_HEADERS).flatMap(([name, patterns]) => {
    const value = response.headers.get(name);
    if (value === null) return [`${path}: ${name}: missing`];
    if (patterns.every((pattern) => pattern.test(value))) return [];
    return [`${path}: ${name}: unexpected value "${value}"`];
  });
}

const base = process.argv[2];
if (!base) throw new Error("Usage: pnpm smoke <url>");
const attempts = Math.max(1, Number(process.env.SMOKE_ATTEMPTS) || 1);
const delay = Number(process.env.SMOKE_DELAY_MS ?? 5_000);

let failures: string[] = [];
for (let attempt = 1; attempt <= attempts; attempt++) {
  if (attempt > 1) await new Promise((done) => setTimeout(done, delay));
  failures = (
    await Promise.all([...PATHS, TEST_ONLY_PATH].map((path) => checkPath(base, path)))
  ).flat();
  if (failures.length === 0) break;
}

for (const failure of failures) console.error(`FAIL ${failure}`);
if (failures.length > 0) process.exitCode = 1;
else console.log(`OK ${base}`);

export {};
