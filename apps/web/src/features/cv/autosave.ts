import type { SavedCv } from "@jobdash/core";
import type { CvChanges, CvSkillInput, CvText } from "@jobdash/core/schemas";
import type { ActionResult } from "@/server/define-action";

type Settings = Pick<
  CvChanges,
  "name" | "language" | "targetRoleId" | "template" | "templateOptions" | "needsTranslation"
>;
/** What changed on the CV. A skill that is null was removed. */
export type Edits = Settings & { text?: CvText; skills?: Map<number, CvSkillInput | null> };

type Refusal = Extract<ActionResult<SavedCv>, { ok: false }>["message"];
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
  ...((older.text ?? newer.text) && { text: { ...older.text, ...newer.text } }),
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
  save: (changes: CvChanges) => Promise<ActionResult<SavedCv>>;
  onStatus: (status: SaveStatus) => void;
  /** With the headline that followed a new role or language, unless it was typed over since. */
  onSaved: (edits: Edits, saved: SavedCv) => void;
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
  let isHeld = false;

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
      const isTypedOver = (waiting as Edits | null)?.text?.headline !== undefined;
      const { newHeadline, ...saved } = result.value;
      onSaved(sent, isTypedOver || newHeadline === undefined ? saved : { ...saved, newHeadline });
    }
    return !isHeld;
  };

  /** Saves what is waiting, now. False if something is still unsaved after that. */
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
    /** Something on the page can't be saved as it is, such as half an email address. */
    hold: (value: boolean) => {
      isHeld = value;
    },
    hasSaved: () => hasSaved,
    hasUnsaved: () => waiting !== null || running !== null || isHeld,
  };
}
