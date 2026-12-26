import "server-only";
import { createDb } from "@jobdash/db/client";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getEnv, getVars } from "@/env";
import { createAuth, type AuthDeps } from "./create-auth";
import { getSignInState } from "./sign-in-state";

/** Production has one address. Each pull request has its own, so those are matched by pattern. */
function getBaseURL(): AuthDeps["baseURL"] {
  const vars = getVars();
  if (vars.APP_ENV === "production") return vars.APP_URL;
  if (vars.APP_ENV === "preview") return { allowedHosts: [vars.PREVIEW_HOSTS], protocol: "https" };
  return { allowedHosts: ["localhost:*"], protocol: "http" };
}

/** Builds the auth instance for the current request. */
export function getAuth() {
  const { DB, BETTER_AUTH_SECRET } = getEnv();
  return createAuth({ db: createDb(DB), secret: BETTER_AUTH_SECRET, baseURL: getBaseURL() });
}

export const getCurrentSignInState = cache(async () => {
  // First, so that Next doesn't try to build the page ahead of time, without bindings.
  const requestHeaders = await headers();
  return getSignInState(getAuth(), requestHeaders);
});

/** The signed-in user; anyone else goes to the sign-in page. */
export async function requireSignedIn() {
  const state = await getCurrentSignInState();
  if (state.status !== "signed-in") redirect("/sign-in");
  return state.user;
}
