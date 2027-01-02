import type { Db } from "@jobdash/db/client";
import { appSetting } from "@jobdash/db/schema/settings";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { aiCapsSchema, type AiCaps } from "./schemas";

const SWITCH = "ai_switch";
const CAPS = "ai_caps";

/** Until the owner changes them (ADR 0007, 0017 and 0021). */
export const DEFAULT_CAPS: AiCaps = {
  globalMonth: 10,
  extractionDay: 0.25,
  guestDay: 0.2,
  guestMonth: 1,
  memberDay: 1,
  memberMonth: 5,
  guestPool: 3,
};

export type AiSettings = { isOn: boolean; caps: AiCaps };

/** AI is off until the owner switches it on, and also when the setting can't be read. */
export async function readAiSettings(db: Db): Promise<AiSettings> {
  const rows = await db
    .select()
    .from(appSetting)
    .where(inArray(appSetting.key, [SWITCH, CAPS]));
  const stored = (key: string): unknown => {
    const value = rows.find((row) => row.key === key)?.value;
    try {
      return value === undefined ? undefined : JSON.parse(value);
    } catch {
      return null;
    }
  };
  const caps = stored(CAPS);
  // A limit that came after the last save has its default.
  const parsed = aiCapsSchema.safeParse({
    ...DEFAULT_CAPS,
    ...z.looseObject({}).catch({}).parse(caps),
  });
  return {
    isOn: stored(SWITCH) === true && parsed.success,
    caps: parsed.success ? parsed.data : DEFAULT_CAPS,
  };
}

/** Two settings and not one, so that saving the limits can't switch AI back on. */
const save = (db: Db, key: string, content: unknown, now: number) => {
  const values = { value: JSON.stringify(content), updatedAt: new Date(now) };
  return db
    .insert(appSetting)
    .values({ key, ...values })
    .onConflictDoUpdate({ target: appSetting.key, set: values });
};
export const saveSwitch = (db: Db, isOn: boolean, now: number) => save(db, SWITCH, isOn, now);
export const saveCaps = (db: Db, caps: AiCaps, now: number) => save(db, CAPS, caps, now);
