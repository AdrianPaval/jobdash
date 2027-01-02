import type { SavedCv } from "@jobdash/core";
import type { CvChanges, CvSkillInput, CvText } from "@jobdash/core/schemas";
import { createSaver, type SaveStatus } from "@/features/autosave/saver";
import type { ActionResult } from "@/server/define-action";

type Settings = Pick<
  CvChanges,
  "name" | "language" | "targetRoleId" | "template" | "templateOptions" | "needsTranslation"
>;
/** What changed on the CV. A skill that is null was removed. */
export type Edits = Settings & { text?: CvText; skills?: Map<number, CvSkillInput | null> };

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

/** Saves what changed on a CV. */
export const createAutosave = ({ id, save, onStatus, onSaved }: Options) =>
  createSaver<Edits, SavedCv>({
    ...{ merge, onStatus },
    save: (edits) => save(toChanges(id, edits)),
    onSaved: (sent, { newHeadline, ...saved }, waiting) => {
      const isTypedOver = waiting?.text?.headline !== undefined;
      onSaved(sent, isTypedOver || newHeadline === undefined ? saved : { ...saved, newHeadline });
    },
  });
