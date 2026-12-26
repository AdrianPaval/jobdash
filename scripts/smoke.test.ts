import { spawn } from "node:child_process";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";

// The headers ADR 0015 asks for, written out by hand.
const GOOD_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=63072000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=()",
  "X-Robots-Tag": "noindex",
};

/** Runs the real script against a local site and returns its exit code and output. */
async function smoke(site: RequestListener, env: Record<string, string> = {}) {
  const server = createServer(site);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    return await new Promise<{ code: number | null; output: string }>((done) => {
      const child = spawn(process.execPath, ["scripts/smoke.ts", url], {
        env: { ...process.env, ...env },
      });
      let output = "";
      child.stdout.on("data", (chunk) => (output += chunk));
      child.stderr.on("data", (chunk) => (output += chunk));
      child.on("close", (code) => done({ code, output }));
    });
  } finally {
    server.close();
  }
}

/** A healthy site, with some headers changed or removed. */
function site(headers: Record<string, string | undefined> = {}): RequestListener {
  return (request, response) => {
    if (request.url === "/api/test/sign-in") response.statusCode = 404;
    for (const [name, value] of Object.entries({ ...GOOD_HEADERS, ...headers })) {
      if (value !== undefined) response.setHeader(name, value);
    }
    response.end("ok");
  };
}

test("passes on a healthy site", async () => {
  const { code, output } = await smoke(site());
  expect(code, output).toBe(0);
});

for (const status of [404, 500, 302]) {
  test(`fails when the home page answers ${status}`, async () => {
    const { code, output } = await smoke((request, response) => {
      response.statusCode = status;
      if (status === 302) response.setHeader("Location", "/elsewhere");
      if (request.url === "/elsewhere") response.statusCode = 200;
      site()(request, response);
    });
    expect(code, output).toBe(1);
    expect(output).toMatch(new RegExp(`/: expected 200, got ${status}`));
  });
}

for (const name of Object.keys(GOOD_HEADERS)) {
  test(`fails when ${name} is missing`, async () => {
    const { code, output } = await smoke(site({ [name]: undefined }));
    expect(code, output).toBe(1);
    expect(output).toMatch(new RegExp(`${name}: missing`, "i"));
  });
}

const WEAKENED: [string, string][] = [
  ["Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'"],
  ["Content-Security-Policy", "default-src *; frame-ancestors 'none'"],
  [
    "Content-Security-Policy",
    "default-src 'self'; script-src * 'unsafe-eval'; frame-ancestors 'none'",
  ],
  ["Strict-Transport-Security", "max-age=0"],
  ["X-Content-Type-Options", "sniff"],
  ["X-Robots-Tag", "all"],
];
for (const [name, value] of WEAKENED) {
  test(`fails when ${name} is weakened to "${value}"`, async () => {
    const { code, output } = await smoke(site({ [name]: value }));
    expect(code, output).toBe(1);
    expect(output).toMatch(new RegExp(`${name}: unexpected value`, "i"));
  });
}

test("fails when the health check answers 500, as it does without its database", async () => {
  const { code, output } = await smoke((request, response) => {
    if (request.url === "/api/health") response.statusCode = 500;
    site()(request, response);
  });
  expect(code, output).toBe(1);
  expect(output).toMatch(/\/api\/health: expected 200, got 500/);
});

test("fails when the site has the test-only sign-in route", async () => {
  const { code, output } = await smoke((_request, response) => {
    for (const [name, value] of Object.entries(GOOD_HEADERS)) response.setHeader(name, value);
    response.end("ok");
  });
  expect(code, output).toBe(1);
  expect(output).toMatch(/\/api\/test\/sign-in: expected 404, got 200/);
});

test("fails when the site can't be reached", async () => {
  const { code, output } = await smoke((request) => request.socket.destroy());
  expect(code, output).toBe(1);
  expect(output).toMatch(/\/: no answer/);
});

test("passes when a new deploy recovers within the allowed attempts", async () => {
  let requests = 0;
  const { code, output } = await smoke(
    (request, response) => {
      if (++requests === 1) response.statusCode = 404;
      site()(request, response);
    },
    { SMOKE_ATTEMPTS: "2", SMOKE_DELAY_MS: "10" },
  );
  expect(code, output).toBe(0);
});

test("sends the Access service token when it has one", async () => {
  const { code, output } = await smoke(
    (request, response) => {
      const { "cf-access-client-id": id, "cf-access-client-secret": secret } = request.headers;
      if (id !== "test.access" || secret !== "test-secret") response.statusCode = 403;
      site()(request, response);
    },
    { CF_ACCESS_CLIENT_ID: "test.access", CF_ACCESS_CLIENT_SECRET: "test-secret" },
  );
  expect(code, output).toBe(0);
});

for (const attempts of ["0", "many"]) {
  test(`still checks the site when SMOKE_ATTEMPTS is "${attempts}"`, async () => {
    const { code, output } = await smoke(site({ "X-Robots-Tag": undefined }), {
      SMOKE_ATTEMPTS: attempts,
    });
    expect(code, output).toBe(1);
  });
}
