import type { CvChanges, CvSkillInput } from "@jobdash/core/schemas";
import type { ActionResult } from "@/server/define-action";

type Settings = Pick<CvChanges, "name" | "language" | "targetRoleId">;
/** What changed on the form. A skill that is null was removed. */
export type Edits = Settings & { skills?: Map<number, CvSkillInput | null> };

type Refusal = Extract<ActionResult<void>, { ok: false }>["message"];
export type SaveStatus =
  | { is: "idle" | "saving" | "retrying" }
  | { is: "saved"; at: Date }
  /** The server won't take it. It isn't sent again until something else changes. */
  | { is: "refused"; reason: Refusal };

const QUIET_MS = 700;
const FIRST_RETRY_MS = 2000;
const LAST_RETRY_MS = 30_000;

const merge = (older: Edits, newer: Edits): Edits => ({
  ...older,
  ...newer,
  skills: new Map([...(older.skills ?? []), ...(newer.skills ?? [])]),
});

/** As the server takes it: only what changed. */
function toChanges(id: string, { skills = new Map(), ...settings }: Edits): CvChanges {
  const setSkills = [...skills.values()].filter((one) => one !== null);
  const removeSkills = [...skills].flatMap(([skillId, one]) => (one === null ? [skillId] : []));
  return {
    id,
    ...settings,
    ...(setSkills.length > 0 && { setSkills }),
    ...(removeSkills.length > 0 && { removeSkills }),
  };
}

type Options = {
  id: string;
  save: (changes: CvChanges) => Promise<ActionResult<void>>;
  onStatus: (status: SaveStatus) => void;
  onSaved: (edits: Edits) => void;
};

/**
 * Saves edits after a pause, one save at a time. What fails goes again with whatever changed since:
 * a save says how things should be, so sending it twice is safe.
 */
export function createAutosave({ id, save, onStatus, onSaved }: Options) {
  let waiting: Edits | null = null;
  let running: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let hasSaved = false;

  const run = async () => {
    while (waiting) {
      const sent: Edits = waiting;
      waiting = null;
      onStatus({ is: "saving" });
      const result = await save(toChanges(id, sent)).catch(() => null);
      if (!result || (!result.ok && result.message === "errors.unexpected")) {
        waiting = merge(sent, waiting ?? {});
        onStatus({ is: "retrying" });
        timer = setTimeout(
          () => void flush(),
          Math.min(FIRST_RETRY_MS * 2 ** failures++, LAST_RETRY_MS),
        );
        return false;
      }
      failures = 0;
      if (!result.ok) {
        // Changes made meanwhile may have put it right.
        if (waiting) timer = setTimeout(() => void flush(), QUIET_MS);
        waiting = merge(sent, waiting ?? {});
        onStatus({ is: "refused", reason: result.message });
        return false;
      }
      hasSaved = true;
      onStatus({ is: "saved", at: new Date() });
      onSaved(sent);
    }
    return true;
  };

  /** Saves what is waiting, now. False if that didn't work. */
  const flush = () => {
    clearTimeout(timer);
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  };

  return {
    edit: (edits: Edits) => {
      waiting = merge(waiting ?? {}, edits);
      if (running) return; // it goes on with this by itself
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), QUIET_MS);
    },
    flush,
    hasSaved: () => hasSaved,
    hasUnsaved: () => waiting !== null || running !== null,
  };
}
