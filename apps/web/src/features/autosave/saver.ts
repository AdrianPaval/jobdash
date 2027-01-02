import type { ActionResult, Refusal } from "@/server/define-action";

export type SaveStatus =
  | { is: "idle" | "saving" | "retrying" }
  | { is: "saved"; at: Date }
  /** The server won't take it. It isn't sent again until something else changes. */
  | { is: "refused"; reason: Refusal };

const QUIET_MS = 700;
const FIRST_RETRY_MS = 2000;
const LAST_RETRY_MS = 30_000;

type Options<Edits, Saved> = {
  save: (edits: Edits) => Promise<ActionResult<Saved>>;
  merge: (older: Edits, newer: Edits) => Edits;
  onStatus: (status: SaveStatus) => void;
  /** `waiting` is what changed since these were sent. */
  onSaved?: (edits: Edits, saved: Saved, waiting: Edits | null) => void;
};

/**
 * Saves edits after a pause, one save at a time. What fails goes again with whatever changed since:
 * a save says how things should be, so sending it twice is safe.
 */
export function createSaver<Edits, Saved>({
  save,
  merge,
  onStatus,
  onSaved,
}: Options<Edits, Saved>) {
  let waiting: { edits: Edits } | null = null;
  let running: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let hasSaved = false;
  let isHeld = false;

  /** What came in while `sent` was on its way, read anew each time. */
  const since = () => waiting;
  const putBack = (sent: Edits) => {
    waiting = { edits: waiting ? merge(sent, waiting.edits) : sent };
  };

  const run = async () => {
    while (waiting) {
      const sent: Edits = waiting.edits;
      waiting = null;
      onStatus({ is: "saving" });
      const result = await save(sent).catch(() => null);
      if (!result || (!result.ok && result.message === "errors.unexpected")) {
        putBack(sent);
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
        if (since()) timer = setTimeout(() => void flush(), QUIET_MS);
        putBack(sent);
        onStatus({ is: "refused", reason: result.message });
        return false;
      }
      hasSaved = true;
      onStatus({ is: "saved", at: new Date() });
      onSaved?.(sent, result.value, since()?.edits ?? null);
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
      waiting = { edits: waiting ? merge(waiting.edits, edits) : edits };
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
