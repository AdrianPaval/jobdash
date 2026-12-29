import "server-only";
import { cache } from "react";
import { getActor } from "./get-actor";
import { getCore } from "./get-core";

/** The CVs of the signed-in user. The shell names the active one on every page, so it is read once. */
export const getMyCvs = cache(async () => {
  const actor = await getActor();
  const list = actor && (await getCore().as(actor).cv.list());
  return list?.ok ? list.value : null;
});
