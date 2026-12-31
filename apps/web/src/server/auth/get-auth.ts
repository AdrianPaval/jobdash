import "server-only";
import { createDb } from "@jobdash/db/client";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getEnv, getVars } from "@/env";
import { getCore } from "../get-core";
import { createAuth, type AuthDeps } from "./create-auth";
import { getSignInState } from "./sign-in-state";

/** Production has one address. Each pull request has its own, so those are matched by pattern. */
function getBaseURL(): AuthDeps["baseURL"] {
  const vars = getVars();
  if (vars.APP_ENV === "production") return vars.APP_URL;
  if (vars.APP_ENV === "preview") return { allowedHosts: [vars.PREVIEW_HOSTS], protocol: "https" };
  return { allowedHosts: ["localhost:*"], protocol: "http" };
}

/** The keys of our GitHub app. A computer can do without; elsewhere they are required. */
export function getGitHub() {
  const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret } = getVars();
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

/** Builds the auth instance for the current request. */
export function getAuth() {
  const { DB, BETTER_AUTH_SECRET } = getEnv();
  return createAuth({
    db: createDb(DB),
    visitor: getCore().visitor(),
    secret: BETTER_AUTH_SECRET,
    baseURL: getBaseURL(),
    github: getGitHub(),
  });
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

/**
 * The owner, with the second factor passed. Everyone else sees the 404 of an address that
 * doesn't exist, signed out too (what the raw answer still shows: ADR 0021). An owner who still has to
 * set up the second factor is sent to do that.
 */
export async function requireOwner() {
  const state = await getCurrentSignInState();
  if (state.status === "must-set-up-2fa") redirect("/sign-in");
  if (state.status !== "signed-in" || state.user.role !== "admin") notFound();
  return state.user;
}
