import "server-only";
import type { CvChoice } from "@/features/applications/components/mark-sent";
import { getActor } from "./get-actor";
import { getCore } from "./get-core";

/** The signed-in user's CVs, to say which one was sent. It reads them whole, to know which are damaged. */
export async function getCvChoices(): Promise<CvChoice[]> {
  const actor = await getActor();
  const found = actor && (await getCore().as(actor).cv.listWhole());
  if (!found?.ok) return [];
  return found.value.map(({ id, name, isActive, damaged }) => ({
    ...{ id, name, isActive },
    isDamaged: damaged !== undefined,
  }));
}
