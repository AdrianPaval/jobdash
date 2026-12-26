# Research for build 0.3: test harness facts

Researched 2026-12-26 against primary sources only: official docs, package source and type definitions. Extends [research 20](20-testing-on-cloudflare.md) and checks [ADR 0024](../../adr/0024-testing-strategy.md).

Markers:

- **SOURCE**: read in the published package or the tagged repo. The file is named.
- **PROBE**: run in a throwaway folder outside the repo, on Windows with Node 22.23 and the versions below. Tiny Workers and a tiny Next.js app, **not** the OpenNext build.
- **UNVERIFIED**: inferred, or no primary source confirms it.

Versions: `wrangler` 4.177.0, `@cloudflare/vitest-plugin` 1.13.2, `vitest` and `@vitest/*` 5.1.2, `msw` 3.0.13, `@msw/cloudflare` 0.2.0, `vitest-browser-react` 2.3.0, `playwright` 1.66.1, `next` 16.5.3, `better-auth` 1.7.32, `ai` 7.1.20, `axe-core` 4.14.1.

## Summary: what changes the build
1. **`createTestHarness()` does what ADR 0024 hopes for.** One process runs `web` and `ingest` together, the `script_name` Workflow binding works, and both share one D1 (PROBE). Only the OpenNext build itself is untested (§1).
2. **For a built Worker, only the harness can intercept outbound `fetch`.** `wrangler dev` and `opennextjs-cloudflare preview` offer no option for it (§1).
3. **MSW 3 renamed `onUnhandledRequest` to `onUnhandledFrame`.** The old name is ignored and requests go out with a warning. Cloudflare's docs still show the old name (§2).
4. **`onUnhandledFrame: "error"` still lets asset-looking URLs through** (`.png` and similar). Use a function that throws `Response.error()` to block everything (§2).
5. **Each inline workerd project needs `server: { deps: { inline: true } }`.** That is the reported workaround for #16252 (§2).
6. **`export const save = defineAction(...)` is legal in a `"use server"` file** and builds with Turbopack (SOURCE, PROBE). Re-exporting an imported action compiles but broke the Turbopack build in the probe, so the lint rule should ban it (§3).
7. **`pageExtensions` keeps a test route out of the build**, with both bundlers (PROBE). It also leaves it out of `next typegen` (§4).
8. **`testUtils()` can set extra session fields** through a `session` option, and our session hooks run with a `null` context (§5).
9. **`server-only` needs an alias or the `react-server` condition** in the Node project. Neither is in the published Next.js docs for Vitest (§8).
10. **On GitHub, a skipped required check counts as passed.** A job skipped because its `needs` failed does not block a merge by itself (§10).

## 1. Wrangler `createTestHarness()`
SOURCE: `wrangler-dist/cli.d.ts` and `cli.js` (`createTestHarness`, `MultiworkerRuntimeController`). Docs: [test server](https://developers.cloudflare.com/workers/testing/test-server/), [configure](https://developers.cloudflare.com/workers/testing/test-server/configure/), [prepare state](https://developers.cloudflare.com/workers/testing/test-server/prepare-test-state/), [integrations](https://developers.cloudflare.com/workers/testing/test-server/integrations/).

**Signature**
```ts
createTestHarness(options?: { root?: string; workers: WorkerInput[] }): TestHarness;
type WorkerInput =
  | { configPath: string | URL; env?: string; prebuiltWorkerDir?: string | URL;
      vars?: Record<string, Json>; secrets?: Record<string, string>;
      bindingOverrides?: Record<string, string> } // binding name -> Worker name in the harness
  | { config: InlineWranglerConfig };
```

- **`TestHarness`:** `listen()`, `fetch()`, `getWorker(name?)`, `getLogs()`, `clearLogs()`, `debug()`, `update()`, `reset()`, `close()`.
- **Worker handle:** `fetch`, `scheduled({ cron, scheduledTime })`, `email`, `getEnv()`, `applyD1Migrations(binding)`, `introspectWorkflow(binding)`, `introspectWorkflowInstance(binding, id)`, `getExport()`, and Durable Object helpers.

**What it can and cannot set**

| Need | Answer |
| --- | --- |
| Several Workers | Yes, in one Miniflare. The first is the primary and answers the URL when no route matches |
| Bundling | Runs the normal Wrangler build of `main`. `prebuiltWorkerDir` skips it, using the output of `wrangler deploy --dry-run --outdir` |
| Vars and secrets | `vars` and `secrets` override the config, and can add new names (PROBE) |
| Environment | `env` picks a Wrangler environment. There is no option for our `previews` block (SOURCE) |
| Port | **Fixed to `127.0.0.1`, random port.** No option (SOURCE) |
| Persistence | **Always off** (`persist: false`). No path option. `reset()` recreates storage and can change the URL (SOURCE, PROBE) |
| Migrations | `applyD1Migrations("DB")` reads `migrations_dir` from that Worker's config |

**PROBE:** two Workers, with static assets and D1 on `web`, and a Workflow in `ingest` bound through `script_name`:
- `web` started the Workflow, its step wrote to D1, and `web` read the row. Both configs used the same `database_id`.
- `getWorker("ingest").scheduled()` returned `outcome: "ok"` and started an instance.
- `introspectWorkflow("INGEST")` works from `web`. A second session on the same Workflow throws until the first is disposed.

**The random port and `APP_URL`:** start first with `listen()`, then pass its `url` back in. In the probe `update()` kept the URL and the D1 rows.
```ts
await server.update((o) => ({ ...o, workers: [{ ...o.workers[0], vars: { APP_URL: url.origin } }, o.workers[1]] }));
```

**Trap:** with several Workers, the protocol of `request.url` and the rewritten `Origin` come from whichever Worker bundled last ([#16268](https://github.com/cloudflare/workers-sdk/issues/16268), open). It caused `INVALID_ORIGIN` errors from Better Auth for the reporter. Give all Workers the same `dev.upstream_protocol`, or leave it unset everywhere.

**Outbound `fetch`**
- It leaves from **the Node process that called `createTestHarness()`**, through `globalThis.fetch` (SOURCE: `outboundService` in `resolveWorkerInputs`; [docs](https://developers.cloudflare.com/workers/testing/test-server/prepare-test-state/)). So `msw/node` in that same process sees it.
- PROBE: MSW answered calls from both Workers, including one inside a Workflow step.
- A blocked request reaches the Worker as a **500 response, not a thrown error**, whatever MSW throws (PROBE).
- MSW also sees the test's own Node-side calls to the harness URL. Let `127.0.0.1` through.

**With Playwright**, the docs use worker-scoped fixtures ([integrations](https://developers.cloudflare.com/workers/testing/test-server/integrations/)). Each Playwright worker then gets its own server, database and mocks. Shortened, with the MSW option name corrected:
```ts
// { scope: "worker" } fixtures: `network` calls setupServer().listen({ onUnhandledFrame }), then `server`:
const s = createTestHarness({ workers: [{ configPath: "apps/web/wrangler.jsonc" }, { configPath: "apps/ingest/wrangler.jsonc" }] });
await s.listen(); await use(s); await s.close();
// test-scoped fixture:
baseURL: async ({ server }, use) => use((await server.listen()).url.href),
```

- `storageState` files made against one server do not fit another: each has its own database. Create sessions per Playwright worker, or run one shared harness.
- A small script started by Playwright's `webServer` can hold the harness and MSW, but tests then cannot change handlers directly. `webServer.wait.stdout` can capture the random port from its output (§7).

**Plain `wrangler dev` and `opennextjs-cloudflare preview`**
- `preview` fills the local cache, then runs `wrangler dev` ([source](https://github.com/opennextjs/opennextjs-cloudflare/blob/%40opennextjs/cloudflare%401.21.2/packages/cloudflare/src/cli/commands/preview.ts)).
- `wrangler dev --help` lists no outbound option. Even `--local` "does not block outbound network requests" ([docs](https://developers.cloudflare.com/workers/local-development/)).
- What is left is app-level: a base URL in a var that points at a fake server.

**UNVERIFIED:** that the harness runs `.open-next/worker.js`. Its config is an ordinary `main` plus `assets`, so it should. The harness also skips the cache filling that `preview` does; that matters only if we use an incremental cache.

`createTestHarness()` reads Wrangler configs only. Its successor `@cloudflare/test-server` needs `cloudflare.config.ts`, so it does not fit this repo today ([migration guide](https://developers.cloudflare.com/workers/testing/test-server/migrate-from-create-test-harness/)).

## 2. Workers Vitest plugin and mixed projects
**PROBE: one root config with all three projects passes**, including Istanbul coverage. The shape that worked:
```ts
export default defineConfig(async () => ({
  test: {
    coverage: { provider: "istanbul", reporter: ["text", "json-summary"], include: ["packages/*/src/**", "apps/*/src/**"] },
    projects: [
      {
        plugins: [cloudflareTest({ miniflare: {
          compatibilityDate: "2026-12-17", compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"], r2Buckets: ["FILES"],
          bindings: { TEST_MIGRATIONS: await readD1Migrations(migrationsDir) },
        } })],
        test: { name: "workerd", include: [/* … */], setupFiles: ["…"], server: { deps: { inline: true } } },
      },
      { resolve: { alias: { "server-only": emptyFile } }, test: { name: "node", environment: "node", include: [/* … */] } },
      { plugins: [react()], test: { name: "component", include: [/* … */], browser: { /* §6 */ } } },
    ],
  },
}));
```

- **The nearest `package.json` needs `"type": "module"`**, or the config fails to load: the plugin is ESM only (PROBE). Ours has it.
- **No Wrangler config is needed.** Leaving out `wrangler` and `config` also skips `.dev.vars` and `.env`, so local secrets cannot leak into tests ([docs](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/)). Without a `compatibilityDate`, it uses the latest local one.
- **Inline projects inherit the root config** since Vitest 5 (`extends` is on by default), and arrays such as `setupFiles` are joined. Keep project plugins out of the root ([projects](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/projects.md)).
- **Node:** Vitest 5 needs `^22.12 || ^24 || >=26`; Wrangler and Miniflare need `>=22.19` (npm `engines`).

**Types** ([docs](https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/), [D1 example](https://github.com/cloudflare/workers-sdk/tree/main/fixtures/vitest-plugin-examples/d1))
- `@cloudflare/vitest-plugin/types` in `types` gives `cloudflare:test`.
- `env` comes from `cloudflare:workers`. The `env` and `SELF` exports of `cloudflare:test` are deprecated (SOURCE: `types/cloudflare-test.d.ts`).
- With no Wrangler config for the package, declare the bindings by hand:
```ts
declare namespace Cloudflare { interface Env { DB: D1Database; TEST_MIGRATIONS: import("cloudflare:test").D1Migration[] } }
```

**Setup file: migrations and blocked network**
- Setup files run outside the per-file storage isolation and may run several times. `applyD1Migrations()` skips what is already applied ([example](https://github.com/cloudflare/workers-sdk/tree/main/fixtures/vitest-plugin-examples/d1)).
```ts
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { network } from "./network"; // export const network = setupNetwork() from "@msw/cloudflare"

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
beforeAll(async () => {
  network.configure({
    onUnhandledFrame({ frame, defaults }) {
      defaults.error(); // only prints
      throw Response.error(); // blocks it: fetch rejects, as in a network failure
    },
  });
  await network.enable();
});
afterEach(() => network.resetHandlers());
afterAll(() => network.disable());
```

- `setupNetwork()` takes no options, and the default for unhandled requests is `"warn"`, which **lets them out**. `configure()` must come before `enable()` (SOURCE: `@msw/cloudflare` `build/index.mjs`, `msw` `interceptor-source.js`).
- `onUnhandledRequest` does not appear anywhere in `msw` 3.0.13's `lib`. `msw/node` reads only `onUnhandledFrame` (SOURCE: `lib/node/index.js`). PROBE: with the old name, the request went out.
- The `"error"` strategy skips "common assets". PROBE: `https://b.invalid/logo.png` was attempted on the network. The function form has no such exception.
- **What the function throws matters** (PROBE): `Response.error()` makes `fetch` reject with a `TypeError`. A plain `Error` gives the code under test a 500 response instead, which it may treat as a normal upstream failure.
- Code that catches fetch errors can still hide a blocked call. Record the URLs in the function and fail the test in `afterEach` if there are any.

**Open issues, checked 2026-12-26**
- [#17153](https://github.com/cloudflare/workers-sdk/issues/17153), inline snapshots rewrite the wrong test: open. The fix, [#17568](https://github.com/cloudflare/workers-sdk/pull/17568), is open and approved. Keep the ban. A comment reports that `--no-fs-module-cache` avoids it.
- [#16252](https://github.com/cloudflare/workers-sdk/issues/16252), CommonJS loaded as ESM: open. It hits **inline projects** on Vitest 5, because the plugin's own `inline` setting does not reach them. Set `server.deps.inline: true` on the project.

**Coverage**
- `coverage` and `reporters` are root-only; coverage is for the whole process ([projects](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/projects.md)).
- V8 coverage does not work in workerd, so the one provider must be Istanbul ([known issues](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/)).
- PROBE: workerd, Node and browser tests all counted in one `coverage/coverage-summary.json`. Read `total.lines.pct`.
- By default only files that tests load are listed; `coverage.include` adds the rest ([coverage](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/coverage.md)).

## 3. Next.js `"use server"`
SOURCE: [`server_actions.rs`](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-custom-transforms/src/transforms/server_actions.rs) at `v16.5.3`, and its [fixtures](https://github.com/vercel/next.js/tree/v16.5.3/crates/next-custom-transforms/tests/fixture/server-actions/server-graph) and [error fixtures](https://github.com/vercel/next.js/tree/v16.5.3/crates/next-custom-transforms/tests/errors/server-actions/server-graph). Docs: [use server](https://nextjs.org/docs/app/api-reference/directives/use-server), [invalid value](https://nextjs.org/docs/messages/invalid-use-server-value).

**Exports in a file with a top-level directive**

| Shape | Result |
| --- | --- |
| `export async function f() {}` | OK |
| `export const f = async () => {}`, or an async function expression | OK |
| `export const f = defineAction(async () => {})` | **OK** (fixture 22, PROBE) |
| `export default` + async function, arrow, identifier or call | OK |
| `export { f }`, `export { f as g }`, `export { f as default }`, for local bindings | OK |
| `import { f } from "./x"; export { f }` | Compiles. **The Turbopack build failed while prerendering** (PROBE); the same file built with webpack |
| `export type`, `export { type A } from`, `export type * from`, interfaces | OK, erased |
| Sync function, or sync arrow | Build error: "Server Actions must be async functions" |
| `export const x = 1` (any literal), `export class`, `export default 1` | Build error: "Only async functions are allowed to be exported" |
| `export * from`, `export { x } from`, `export * as ns from` | Build error, same message |
| `export const x = { … }`, an array, or a call that returns a non-function | Compiles, then **throws when the module loads**; in the probe this failed `next build` |

**What happens to a call expression**
- The compiler cannot see inside it. It keeps the call, adds `ensureServerEntryExports([save])`, then `registerServerReference(save, "<id>", null)`.
- The runtime check tests only `typeof action === "function"` ([source](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/build/webpack/loaders/next-flight-loader/action-validate.ts)). **It cannot tell that the function is async or that it came from `defineAction`.** That is the lint rule's job.
- **Every export becomes a public endpoint, used or not.** PROBE: an unused second action was still in `server-reference-manifest.json`.

**Inline directives, inside a function body**
- Allowed in Server Component modules, and in files that already have a file directive. In a Client Component it is a build error.
- Allowed on function declarations, function expressions, arrows, object methods and **static** class methods. Instance methods are an error. The function must be async.
- `this`, `super` and `arguments` are errors inside an action.

**The directive itself**
- It must come before imports and other statements. Comments and other directives such as `"use strict"` may come first.
- Single or double quotes. Parentheses are an error. A template literal is not matched at all, so it is silently **not** a directive (SOURCE: only string literals are checked).
- `"use client"` with `"use server"` in one file is an error. So is `"use cache"` with `"use server"` at the same level. A function may override the file directive with its own.

**What the lint rule should cover**

1. In a file with the directive, allow value exports only as `export const name = defineAction(…)`. Reject functions, arrows, default exports, `export { … }` lists and other initialisers. Types are fine.
2. Reject any inline `"use server"` in a function body. Without this, a Server Component can define an unwrapped action.
3. Check that `defineAction` is imported from our module, not a local function with the same name.

## 4. Leaving a route out of the production build
**`pageExtensions` with a flag**
```ts
const e2e = process.env.E2E === "1";
const nextConfig: NextConfig = {
  pageExtensions: ["tsx", "ts", ...(e2e ? ["e2e.ts"] : [])], // route.e2e.ts exists only when E2E=1
};
```

- The docs describe only custom extensions such as `mdx` for the App Router ([docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/pageExtensions)). Suffixes such as `page.tsx` are documented for the Pages Router, and Next.js tests them in the App Router ([test app](https://github.com/vercel/next.js/tree/v16.5.3/test/e2e/app-dir/middleware-page-extensions)). Using it as a build flag is our own pattern.
- Matching is on everything after the first dot of the file name, for pages, layouts and route handlers alike (SOURCE: [`app_structure.rs`](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-core/src/app_structure.rs), `server/lib/find-page-file.js`).
- **PROBE, Turbopack and webpack:** with `E2E` unset, the route's marker string was in no file of the server or static output. With `E2E=1` it was, and `/api/e2e` was in webpack's route list.
- `proxy` and `instrumentation` files follow the same setting. Keeping plain `ts` and `tsx` in the list leaves them alone.

**Types**
- `next typegen` loads the config, so it needs the same flag. Without it, the route is absent from `validator.ts` and `routes.d.ts` (PROBE).
- `tsc` still checks `route.e2e.ts` if `tsconfig` includes it. Only the route-shape check is missing. Run typegen once with `E2E=1` in CI to cover that.

**Alternative: an inlined flag**
- `env: { E2E_FLAG: … }` in the config is replaced at build time in all code ([docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/env); SOURCE: `build/define-env.js`). A plain `process.env.E2E` is **not** inlined.
- PROBE: `if (process.env.E2E_FLAG === "1") await import("./only-e2e")` left no trace of that module in either bundler when the flag was `"0"`.
- The route itself still exists and answers, so `pageExtensions` is the stronger choice.

**Proof for the acceptance check:** put a unique marker string in the route. After a normal `opennextjs-cloudflare build`, search `.open-next/` for it and expect nothing. Then build with `E2E=1` and expect a match, so the search itself is proven. Use a clean output folder each time.

## 5. Better Auth `testUtils()`
SOURCE: `dist/plugins/test-utils/{auth-helpers,cookie-builder,index}.mjs`, `types.d.mts`, `dist/db/{internal-adapter,with-hooks}.mjs`, `dist/cookies/index.mjs`.
```ts
const { test } = await testAuth.$context;
await test.login({ userId, session: { mfaVerifiedAt: new Date() } }); // field name is only an example
await test.getAuthHeaders({ userId, session }); // Headers with the cookie
await test.getCookies({ userId, domain, session }); // for Playwright's context.addCookies()
```

- **All three create a new session** through `internalAdapter.createSession(userId, false, extraFields, true)`. Each call adds a row.
- **Extra fields:** pass them in `session`. Standard fields (`expiresAt`, `token`, …) are ignored. So an expired session cannot be made this way; update the row afterwards.
- **Hooks run.** `session.create.before` and `after` get the row and `ctx`, which is **`null`** outside an endpoint. A hook that reads `ctx.path` without a guard throws. Hook data is merged last, so a hook can overwrite the fields passed in.
- **If a hook returns `false`,** `createSession` returns `null` and the helper fails with a `TypeError`.

**Cookies**
- One cookie: the signed session token, with `path`, `httpOnly`, `secure`, `sameSite` and `expires` from the instance's own settings. It does not include other cookies, such as a session cache.
- `domain` is the option, else the host of `baseURL`, else `localhost`.
- The `__Secure-` prefix and `secure: true` go together. `useSecureCookies` decides first, then a dynamic base URL's `protocol`, then `https://` in `baseURL`, then production mode.
- **The test instance and the app must share the secret, `baseURL` protocol and cookie settings**, or the app looks for another cookie name. Over the harness's `http://127.0.0.1`, both need an `http` base URL.

## 6. Vitest browser mode
```tsx
// config: browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: "chromium" }] }
const screen = await render(<Button>Go</Button>); // render is async
await expect.element(screen.getByRole("button", { name: "Go" })).toBeVisible();
const { violations } = await axe.run(screen.container, { runOnly: ["wcag2a", "wcag2aa"] });
expect(violations).toEqual([]);
```

- `provider` is a function call. `playwright({ launchOptions, contextOptions, actionTimeout })` is accepted there or per instance; an instance replaces the shared options, with no merge ([docs](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/browser/playwright.md)).
- `vitest-browser-react` exports `render`, `renderHook`, `cleanup` and `configure`. It cleans up **before** each test. `/pure` turns that off ([README](https://github.com/vitest-community/vitest-browser-react)).
- **There is no new browser context per test or per file.** Tests in a file share browser state ([docs](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/config/browser/playwright.md)).
- PROBE: `axe-core` runs unmodified. It passed a correct button and reported `image-alt` for an image without `alt`. Colour contrast needs the real CSS loaded in a setup file.

## 7. Playwright
**CSP violations**
- `addInitScript` runs "after the document was created but before any of its scripts were run" ([docs](https://playwright.dev/docs/api/class-page#page-add-init-script)). A `securitypolicyviolation` listener on `document` is therefore in place before the HTML is parsed.
- **PROBE, Chromium 161:** the listener caught a blocked inline `<style>`, an inline `style` attribute, an image in the initial HTML, and a later `fetch`. Console errors showed the same four, as free text and with one duplicate. Use the event: it has `effectiveDirective`, `blockedURI` and `disposition`.
```ts
await context.exposeBinding("__csp", (_source, v) => violations.push(v));
await context.addInitScript(() =>
  document.addEventListener("securitypolicyviolation", (e) =>
    window.__csp({ directive: e.effectiveDirective, blocked: e.blockedURI })));
```

- Bindings are asynchronous. Check the list in fixture teardown, before the page closes. Leave `bypassCSP` at its default, `false`.

**Block other origins**
```ts
await context.route("**/*", (route) =>
  new URL(route.request().url()).origin === appOrigin ? route.fallback() : route.abort());
```

- Service workers bypass routing: set `serviceWorkers: "block"` ([docs](https://playwright.dev/docs/api/class-browsercontext#browser-context-route)).
- A request that CSP blocks never reaches the route handler (PROBE), so the two checks do not overlap.

**Headers for one origin (the Access token)**
- `extraHTTPHeaders` goes on every request. Use `route.continue({ headers })` for matching origins only.
- **`continue()` headers also follow redirects** ([docs](https://playwright.dev/docs/api/class-route#route-continue)). A redirect from the preview to the Access login host would carry the token. To avoid that, use `route.fetch({ headers, maxRedirects: 0 })` and `route.fulfill({ response })`.
- `context.request` calls do not pass through `route`. Give those headers explicitly (UNVERIFIED in the docs).

**Settings**
- `webServer` takes an array; each entry has `command`, `url`, `name`, `env`, `reuseExistingServer`. `wait: { stdout: /…(?<name>…)/ }` saves a named group as an environment variable, which suits a random port ([docs](https://playwright.dev/docs/test-webserver)).
- `locale` in a project's `use` sets `navigator.language` **and** the `Accept-Language` header ([docs](https://playwright.dev/docs/emulation)).
- `colorScheme` is `"light"` by default. Set `"dark"` per project or with `page.emulateMedia()`. `reducedMotion` works the same way.

## 8. `server-only`, `next/headers` and OpenNext in the Node project
- `server-only` exports an empty file under the `react-server` condition and a file that **throws** by default (SOURCE: its `package.json`).
- PROBE: with no setting, the import fails. Both fixes below pass.

| Fix | Setting | Effect |
| --- | --- | --- |
| Alias | `resolve.alias: { "server-only": "<empty file>" }` | Changes one package. **Prefer this** |
| Condition | `resolve.conditions` plus `ssr.resolve.conditions` and `externalConditions`, all `["react-server"]` | Also switches React to its server build, which can break other imports |

- **Neither is documented for Vitest.** Next.js documents the same alias for Jest ([docs](https://nextjs.org/docs/app/guides/testing/jest)). A docs change proposing it for Vitest was closed unmerged ([#103489](https://github.com/vercel/next.js/pull/103489)).
- `vi.mock("next/headers", () => ({ headers: async () => new Headers() }))` works (PROBE). The same factory form suits `@opennextjs/cloudflare`: return a `getCloudflareContext` that gives `{ env, ctx, cf }`. A factory must return every export the code uses ([docs](https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/modules.md)).

## 9. AI SDK mocks
SOURCE: `dist/test/index.js`, `dist/test-mocks-*.js`; [testing docs](https://ai-sdk.dev/docs/ai-sdk-core/testing).

- `import { MockLanguageModelV4 } from "ai/test"`. Options: `provider`, `modelId`, `supportedUrls`, `doGenerate`, `doStream`. Each `do…` takes a function, one result, or an array.
- With an array, call number _n_ gets item _n_. A call past the end gets `undefined`, so an unexpected extra call fails with a confusing error.
- **`ai/test` is safe in workerd.** It imports only `ai`'s own chunks, `@ai-sdk/provider` and `@ai-sdk/provider-utils`: no Vitest, MSW or Node modules.
- PROBE, inside workerd: first a bad answer, then a good one.
```ts
const result = (text: string) => ({
  content: [{ type: "text" as const, text }], finishReason: { unified: "stop" as const, raw: undefined }, warnings: [],
  usage: { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
           outputTokens: { total: 1, text: 1, reasoning: undefined } },
});
const model = new MockLanguageModelV4({ doGenerate: [result("nope"), result('{"a":1}')] });
const run = () => generateText({ model, prompt: "x", output: Output.object({ schema: z.object({ a: z.number() }) }) });
// 1st run: AI_NoObjectGeneratedError. 2nd: output is { a: 1 }. model.doGenerateCalls has 2 entries.
```

## 10. GitHub checks and branch protection
**Skipped jobs**
- "A job that is skipped will report its status as 'Success'. It will not prevent a pull request from merging, even if it is a required check." ([docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions))
- If a job fails or is skipped, every job that `needs` it is skipped too, unless its `if` says otherwise ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds)). So `e2e` with `needs: build` looks green after a failed build. **Make every job in the chain required**, or add one final job:
```yaml
gate:
  if: ${{ always() }}
  needs: [lint, test, build, e2e, preview]
  runs-on: ubuntu-latest
  steps:
    - run: exit 1
      if: ${{ contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') || contains(needs.*.result, 'skipped') }}
```

**Names**
- A required check is matched by **job name**; for a reusable workflow it is `<job> / <reusable job>`. Workflow, matrix and event are not taken into account ([docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/troubleshooting-rules)).
- Job names must be unique across workflows ([docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)).
- Matrix jobs report one check per combination. The exact name format is UNVERIFIED here: copy it from a real run, or require only the `gate` job.
- Optionally pin the expected source to GitHub Actions, so nothing else can report that name ([docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)).

**Classic protection or a ruleset**

| | Classic branch protection | Ruleset |
| --- | --- | --- |
| Public repo, free personal account | Yes | Yes |
| Admins | **Exempt by default.** Tick "Do not allow bypassing the above settings" | Only the bypass list is exempt |
| Bypass list on a personal repo | Not available (organizations only) | Repository admins can be added |
| Visible to readers | No | Yes, active rulesets are |
| Up to date before merging | Yes ("strict") | Yes |

Sources: [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [creating rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository). For a public portfolio repo, a ruleset with an empty bypass list is the clearer choice. If both exist, the strictest rule applies.

**Job summary and badge without a third party**
- Append Markdown to the file in `$GITHUB_STEP_SUMMARY` ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary)). A short Node script can turn `coverage-summary.json` into a table.
- GitHub's own badge shows only pass or fail: `…/actions/workflows/ci.yml/badge.svg?branch=main` ([docs](https://docs.github.com/en/actions/how-tos/monitor-workflows/add-a-status-badge)).
- **Coverage badge (our design, UNVERIFIED):** a job on `main` writes a small SVG and pushes it to a separate `badges` branch with `contents: write`. The README shows it from there. Pushing it to `main` would hit the protection rules.

## Still to check
- The harness with the real OpenNext build, on Linux CI and Node 24.
- That Better Auth accepts the harness origin after `update()`, with cookies from `getCookies()`.
- Why Turbopack fails on a re-exported import. No matching issue was found. The lint rule avoids it either way.
- Time and memory of one harness per Playwright worker.
