import type { Role } from "@jobdash/core";
import { expect, test as base } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { createTestHarness } from "wrangler";
import { network, refusedRequests } from "../../../testing/no-internet";
import { addUser, PASSWORD } from "../src/server/auth/testing/accounts";
import { watchCsp } from "./checks";
import { messages, type Messages } from "./messages";

type App = { url: string; DB: D1Database };

type WorkerFixtures = {
  /** Both built Workers on a database of their own, one per Playwright worker. */
  app: App;
};
type TestFixtures = {
  /** The texts in this project's language. */
  messages: Messages;
  /** Skips the sign-in pages. Only the journeys about signing in go through them. */
  signInAs: (role: Role) => Promise<void>;
  /** The one owner, with a password, no 2FA yet and every sign-in attempt left. */
  owner: { email: string; password: string };
  /** What the Content Security Policy blocked so far. */
  violations: string[];
  noSurprises: undefined;
};

/** There is only ever one owner. */
const removeOwner = ({ DB }: App) => DB.exec("DELETE FROM user WHERE role = 'admin'");

/** A journey before this one may have left jobs, saved some, or run an ingest: they share a database. */
export async function removeJobs({ DB }: App) {
  await DB.exec("DELETE FROM application");
  await DB.exec("UPDATE job SET representative_posting_id = NULL");
  await DB.exec("DELETE FROM posting");
  await DB.exec("DELETE FROM job");
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  app: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads the pattern
    async ({}, use) => {
      const vars = { APP_ENV: "local" };
      const secrets = {
        BETTER_AUTH_SECRET: "a-secret-used-only-by-the-journeys-0123456789",
        GITHUB_CLIENT_ID: "journey-client",
        GITHUB_CLIENT_SECRET: "journey-secret",
      };
      const server = createTestHarness({
        workers: [
          { configPath: "apps/web/wrangler.jsonc", vars, secrets },
          { configPath: "apps/ingest/wrangler.jsonc", vars },
        ],
      });
      const { url } = await server.listen();
      url.hostname = "localhost"; // sign-in accepts no other local address
      const web = server.getWorker<{ DB: D1Database }>("jobdash-web");
      await web.applyD1Migrations("DB");
      await use({ url: url.origin, DB: (await web.getEnv()).DB });
      await server.close();
      network.close();
    },
    { scope: "worker", timeout: 60_000 },
  ],

  baseURL: async ({ app }, use) => use(app.url),

  messages: async ({ locale }, use) => use(messages[locale?.startsWith("it") ? "it" : "en"]),

  signInAs: async ({ page, app }, use) => {
    await use(async (role) => {
      if (role === "admin") await removeOwner(app);
      const answer = await page.request.post("/api/test/sign-in", { data: { role } });
      expect(answer.status()).toBe(204);
    });
  },

  owner: async ({ app }, use) => {
    const email = "owner@example.com";
    await removeOwner(app);
    await app.DB.exec("DELETE FROM rate_limit"); // the journey before this one may have signed in too
    await addUser(app, await hashPassword(PASSWORD), email, "admin");
    await use({ email, password: PASSWORD });
  },

  violations: async ({ context }, use) => use(await watchCsp(context)),

  noSurprises: [
    async ({ violations }, use) => {
      refusedRequests.length = 0;
      await use(undefined);
      expect(violations, "blocked by the Content Security Policy").toEqual([]);
      expect(refusedRequests, "requests to the internet, made by a Worker").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
