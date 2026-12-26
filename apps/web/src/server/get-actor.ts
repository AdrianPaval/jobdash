import "server-only";
import type { Actor } from "@jobdash/core";
import { getCurrentSignInState } from "./auth/get-auth";

/** Who this request acts as. Nobody without a session, when banned, or as owner before the code. */
export async function getActor(): Promise<Actor | null> {
  const state = await getCurrentSignInState();
  return state.status === "signed-in" ? state.actor : null;
}
