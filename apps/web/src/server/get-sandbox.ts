import "server-only";
import { cache } from "react";
import { getActor } from "./get-actor";
import { getCore } from "./get-core";

/** The sandbox of the signed-in guest. Null for everyone else. */
export const getSandbox = cache(async () => {
  const actor = await getActor();
  const status = actor?.role === "user" ? await getCore().as(actor).sandbox.status() : null;
  return status?.ok ? status.value : null;
});
