import "server-only";
import { cache } from "react";
import { getActor } from "./get-actor";
import { getCore } from "./get-core";

/** The jobs that the signed-in user has saved. The shell counts them on every page, so they are read once. */
export const getSavedJobs = cache(async () => {
  const actor = await getActor();
  const saved = actor && (await getCore().as(actor).applications.saved());
  return saved?.ok ? saved.value : null;
});
