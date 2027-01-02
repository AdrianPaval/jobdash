import "server-only";
import { getTranslations } from "next-intl/server";
import { getActor } from "./get-actor";
import { getMyCvs } from "./get-my-cvs";

/** What to say instead of making one more CV. Undefined while there is room. */
export async function getCapText() {
  const [actor, mine, t] = await Promise.all([getActor(), getMyCvs(), getTranslations("cvs")]);
  if (!mine || mine.cvs.length < mine.cap) return undefined;
  return t(actor?.role === "user" ? "capDemo" : "cap", { cap: mine.cap });
}
