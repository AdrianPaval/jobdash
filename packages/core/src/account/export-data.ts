import type { Db } from "@jobdash/db/client";
import { userPref } from "@jobdash/db/schema/account";
import { eq } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";
import { exportAiUsage } from "../ai/index";
import { exportApplications } from "../applications/export";
import type { Deps } from "../create-core";
import { exportCvs, exportedContentSchema, exportSentCvs } from "../cv/export";
import { CV_CONTENT_VERSION } from "../cv/content";
import { exportInviteUsed } from "../invites/export";
import { exportUser } from "../users/own-account";
import { DEFAULT_SCOPE } from "./scope";

/** Raise it when a key is renamed, moved or removed. */
const EXPORT_VERSION = 1;

async function exportPreferences(db: Db, userId: string) {
  const [saved] = await db.select().from(userPref).where(eq(userPref.userId, userId));
  const { remote, italy } = DEFAULT_SCOPE;
  return {
    searchRemote: saved?.scopeRemote ?? remote,
    searchItaly: saved?.scopeItaly ?? italy,
    updatedAt: saved?.updatedAt ?? null,
  };
}

/**
 * Everything the app holds about a user, as a ZIP (ADR 0026). A table that holds user data adds its part
 * here, or is named in `export-data.test.ts` with the reason why not.
 */
export async function exportData({ db, clock }: Deps, userId: string) {
  const now = new Date(clock.now());
  const { sentCvs, numbers } = await exportSentCvs(db, userId);
  const [who, inviteUsed, preferences, cvs, applications, aiUsage] = await Promise.all([
    exportUser(db, userId),
    exportInviteUsed(db, userId),
    exportPreferences(db, userId),
    exportCvs(db, userId),
    exportApplications(db, userId, numbers),
    exportAiUsage(db, userId),
  ]);
  const file = (content: unknown) => strToU8(`${JSON.stringify(content, null, 2)}\n`);
  const zip = zipSync(
    {
      "export.json": file({
        ...{ format: "jobdash-export", version: EXPORT_VERSION, generatedAt: now },
        ...who,
        ...{ inviteUsed, preferences },
        ...{ cvContentVersion: CV_CONTENT_VERSION, cvs, applications, sentCvs, aiUsage },
      }),
      "cv-content.schema.json": file(exportedContentSchema()),
    },
    { mtime: now },
  );
  return { fileName: `jobdash-export-${now.toISOString().slice(0, 10)}.zip`, zip };
}
